const userModel = require("../../models/user.model");
const ApiError = require("../../utils/ApiError");
const { hashPassword, comparePassword } = require("../../utils/password");
const { generateToken } = require("../../utils/jwt");
const verification = require("./verification.service");

// `verified` travels in the JWT so the auth middleware can block unverified
// accounts without a database lookup on every request.
const tokenFor = (user) =>
    generateToken({ id: user.id, email: user.email, role: user.role, verified: user.email_verified !== false });

/**
 * Register User (body already validated by the `register` Zod schema).
 * The account starts unverified and a 6-digit code is emailed.
 */
const registerUser = async ({ name, email, password, role }) => {
    const fields = {
        name,
        email,
        password: await hashPassword(password),
        role: role === "candidate" ? "candidate" : "interviewer",
    };

    const existingUser = await userModel.findUserByEmail(email);
    let user;
    if (existingUser && existingUser.email_verified === false) {
        // Never confirmed: whoever can now receive the code may take the address.
        user = await userModel.replaceUnverifiedUser(existingUser.id, fields);
    }
    if (existingUser && !user) {
        throw ApiError.conflict("An account with this email already exists. Sign in instead.");
    }
    user ??= await userModel.createUser(fields);

    const sent = await verification.issueCode(user, { force: true });

    return { user, token: tokenFor(user), verification: sent };
};

/**
 * Login User (body validated by the `login` Zod schema).
 */
const loginUser = async ({ email, password }) => {
    const user = await userModel.findUserByEmail(email);

    if (!user || !(await comparePassword(password, user.password))) {
        throw ApiError.unauthorized("Invalid email or password");
    }
    delete user.password;

    const result = { user, token: tokenFor(user) };
    // Unverified: make sure a usable code is on its way.
    if (user.email_verified === false) {
        result.verification = (await verification.ensureCode(user).catch(() => null)) || { emailStatus: "pending" };
    }
    return result;
};

/** POST /auth/verify-email: confirm the code, then hand out a verified token. */
const verifyEmail = async (userId, code) => {
    const user = await userModel.findUserById(userId);
    if (!user) throw ApiError.notFound("User not found");
    if (!user.email_verified) {
        await verification.confirmCode(userId, code);
        user.email_verified = true;
    }
    return { user, token: tokenFor(user) };
};

/** POST /auth/resend-code */
const resendCode = async (userId) => {
    const user = await userModel.findUserById(userId);
    if (!user) throw ApiError.notFound("User not found");
    if (user.email_verified) throw ApiError.badRequest("Your email is already verified.");
    const sent = await verification.issueCode(user);
    if (sent.emailStatus === "failed") throw new ApiError(sent.emailError, 502);
    return sent;
};

module.exports = {
    registerUser,
    loginUser,
    verifyEmail,
    resendCode,
};

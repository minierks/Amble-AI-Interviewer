const { ZodError } = require("zod");

/**
 * Validate req.body against a Zod schema.
 * On success req.body becomes the parsed value (trimmed, lower-cased email, unknown keys dropped).
 * On failure: 400 { success: false, message: <first problem>, errors: { field: message } }.
 */
const validate = (schema) => async (req, res, next) => {
  try {
    req.body = await schema.parseAsync(req.body ?? {});
    next();
  } catch (error) {
    if (!(error instanceof ZodError)) return next(error);
    const errors = {};
    for (const issue of error.issues) {
      const field = issue.path.join(".") || "body";
      if (!errors[field]) errors[field] = issue.message;
    }
    res.status(400).json({ success: false, message: Object.values(errors)[0], errors });
  }
};

module.exports = validate;

import api from "../lib/axios";

// AI mock interviews (students). Server: server/src/routes/practice.routes.js

export const startPractice = async ({ profession, experienceLevel, questionCount, jobDescription }) => {
  const { data } = await api.post("/practice", { profession, experienceLevel, questionCount, jobDescription });
  return data.data; // { session, turn }
};

export const getPractice = async (id) => {
  const { data } = await api.get(`/practice/${id}`);
  return data.data; // session view
};

export const transcribePracticeAnswer = async (id, blob) => {
  const type = blob.type || "audio/webm";
  const ext = type.includes("mp4") ? "mp4" : type.includes("ogg") ? "ogg" : "webm";
  const form = new FormData();
  form.append("audio", new File([blob], `answer.${ext}`, { type }));
  const { data } = await api.post(`/practice/${id}/transcribe`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data.data.text;
};

export const submitPracticeAnswer = async (id, text) => {
  const { data } = await api.post(`/practice/${id}/answer`, { text });
  return data.data; // { session, turn }
};

export const finishPractice = async (id) => {
  const { data } = await api.post(`/practice/${id}/finish`);
  return data.data;
};

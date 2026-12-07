import api from "../lib/axios";

export const createInterview = async ({ candidateName, candidateEmail, jobDescription, profession, experienceLevel }) => {
  const { data } = await api.post("/interviews", {
    candidateName,
    candidateEmail,
    jobDescription,
    profession,
    experienceLevel,
  });
  return data; // { interview, joinLink }
};

export const getAllInterviews = async (params = {}) => {
  const { data } = await api.get("/interviews", { params });
  return data; // { interviews, pagination, count }
};

export const getDashboard = async () => {
  const { data } = await api.get("/interviews/dashboard");
  return data.data; // { total, scheduled, live, completed, cancelled }
};

export const getInterviewById = async (id) => {
  const { data } = await api.get(`/interviews/${id}`);
  return data.interview;
};

export const regenerateJoinLink = async (id) => {
  const { data } = await api.post(`/interviews/${id}/join-link/regenerate`);
  return data.interview;
};

export const updateInterview = async (id, updates) => {
  const { data } = await api.put(`/interviews/${id}`, updates);
  return data.interview;
};

export const deleteInterview = async (id) => {
  const { data } = await api.delete(`/interviews/${id}`);
  return data;
};

export const uploadResume = async (id, file, onProgress) => {
  const formData = new FormData();
  formData.append("resume", file);
  const { data } = await api.post(`/interviews/${id}/resume`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress: (evt) => {
      if (onProgress && evt.total) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    },
  });
  return data.resume;
};

// Public preview of the interview behind a join link (no auth required)
export const joinInterviewByToken = async (token) => {
  const { data } = await api.get(`/interviews/join/${token}`);
  return data.interview; // { id, candidate_name, job_description, status, interviewer_name }
};

// Logged-in student links the interview to their account
export const claimInterview = async (token) => {
  const { data } = await api.post(`/interviews/join/${token}/claim`);
  return data.interview;
};

// Session management
export const startInterview = async (id) => {
  const { data } = await api.post(`/interviews/${id}/start`);
  return data.interview;
};

export const endInterview = async (id) => {
  const { data } = await api.post(`/interviews/${id}/end`);
  return data.interview;
};

export const getSession = async (id) => {
  const { data } = await api.get(`/interviews/${id}/session`);
  return data.session;
};

// ─── Phase 3: Audio + Transcript ──────────────────────────────────

export const uploadAudio = async (id, blob, mimeType, onProgress) => {
  const ext = mimeType?.includes('ogg') ? 'ogg' : mimeType?.includes('mp4') ? 'mp4' : 'webm';
  const file = new File([blob], `interview-audio.${ext}`, { type: mimeType || 'audio/webm' });
  const formData = new FormData();
  formData.append('audio', file);
  const { data } = await api.post(`/interviews/${id}/audio`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (evt) => {
      if (onProgress && evt.total) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    },
  });
  return data;
};

export const getTranscript = async (id) => {
  const { data } = await api.get(`/interviews/${id}/transcript`);
  return data.transcript;
};

export const retryTranscript = async (id) => {
  const { data } = await api.post(`/interviews/${id}/transcript/retry`);
  return data;
};

export const assignSpeakers = async (id, speakerMap) => {
  const { data } = await api.post(`/interviews/${id}/transcript/assign-speakers`, { speakerMap });
  return data;
};

// ─── Phase 4: AI Reports ───────────────────────────────────────────────────

export const generateReports = async (id) => {
  const { data } = await api.post(`/interviews/${id}/reports/generate`);
  return data;
};

export const getCandidateReport = async (id) => {
  const { data } = await api.get(`/interviews/${id}/candidate-report`);
  return data.report;
};

export const getInterviewerReport = async (id) => {
  const { data } = await api.get(`/interviews/${id}/interviewer-report`);
  return data.report;
};

export const retryReports = async (id) => {
  const { data } = await api.post(`/interviews/${id}/reports/retry`);
  return data;
};

// ─── Phase 5: Advanced Analytics ───────────────────────────────────────────

export const getAnalytics = async (id) => {
  const { data } = await api.get(`/interviews/${id}/analytics`);
  return data.analytics;
};

export const generateAnalytics = async (id) => {
  const { data } = await api.post(`/interviews/${id}/analytics/generate`);
  return data;
};

export const retryAnalytics = async (id) => {
  const { data } = await api.post(`/interviews/${id}/analytics/retry`);
  return data;
};

// ─── Phase 6: PDF Reports & Export ─────────────────────────────────────────

const downloadPdfBlob = (data, filename) => {
  const blob = new Blob([data], { type: "application/pdf" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};

export const downloadCandidateReportPdf = async (id, candidateName = "Candidate") => {
  const response = await api.get(`/interviews/${id}/reports/candidate/pdf`, {
    responseType: "blob",
  });
  const safeName = candidateName.replace(/[^a-zA-Z0-9_-]/g, "_");
  downloadPdfBlob(response.data, `Candidate_Report_${safeName}.pdf`);
};

export const downloadInterviewerReportPdf = async (id, interviewerName = "Interviewer") => {
  const response = await api.get(`/interviews/${id}/reports/interviewer/pdf`, {
    responseType: "blob",
  });
  const safeName = interviewerName.replace(/[^a-zA-Z0-9_-]/g, "_");
  downloadPdfBlob(response.data, `Interviewer_Report_${safeName}.pdf`);
};

// ─── Shareable candidate reports ──────────────────────────────────────────

export const createReportShareLink = async (id) => {
  const { data } = await api.post(`/interviews/${id}/share`);
  return data.data; // { token, path }
};

export const revokeReportShareLink = async (id) => {
  await api.delete(`/interviews/${id}/share`);
};

// Public — anyone with the link
export const getSharedReport = async (token) => {
  const { data } = await api.get(`/shared/${token}`);
  return data.data; // { candidateName, interviewerName, profession, experienceLevel, date, report }
};

export const downloadSharedReportPdf = async (token, candidateName = "Candidate") => {
  const response = await api.get(`/shared/${token}/pdf`, { responseType: "blob" });
  downloadPdfBlob(response.data, `Interview_Report_${candidateName.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`);
};

// ─── Resume (private to the interviewer) ──────────────────────────────────

export const getResume = async (id) => {
  const { data } = await api.get(`/interviews/${id}/resume`);
  return data.resume; // { resume_text, uploaded_at } | null
};

/** Opens the original resume PDF in a new tab (fetched with the login token). */
export const openResumeFile = async (id) => {
  const popup = window.open("", "_blank"); // open synchronously so pop-up blockers allow it
  try {
    const response = await api.get(`/interviews/${id}/resume/file`, { responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
    if (popup) popup.location.href = url;
    else window.location.href = url;
    window.setTimeout(() => window.URL.revokeObjectURL(url), 60000);
  } catch (err) {
    popup?.close();
    throw err;
  }
};

/** Email the join link to the candidate again. */
export const resendInvite = async (id) => {
  const { data } = await api.post(`/interviews/${id}/invite`);
  return data.invite; // { invite_status, invite_sent_at, invite_error }
};

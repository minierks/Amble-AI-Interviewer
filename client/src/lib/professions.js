import { useEffect, useState } from "react";
import api from "./axios";

/**
 * Profession tracks come from the server (GET /api/professions) so the list,
 * labels and focus areas are defined in one place: server/src/config/professions.js.
 */
let catalogPromise = null;

export const loadProfessionCatalog = () => {
  if (!catalogPromise) {
    catalogPromise = api
      .get("/professions")
      .then(({ data }) => data.data)
      .catch((err) => {
        catalogPromise = null; // allow a retry next time
        throw err;
      });
  }
  return catalogPromise;
};

export const useProfessions = () => {
  const [catalog, setCatalog] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    loadProfessionCatalog()
      .then((c) => alive && setCatalog(c))
      .catch((e) => alive && setError(e));
    return () => {
      alive = false;
    };
  }, []);

  return { catalog, error, loading: !catalog && !error };
};

export const findProfession = (catalog, id) => catalog?.professions.find((p) => p.id === id) || null;
export const findLevel = (catalog, id) => catalog?.levels.find((l) => l.id === id) || null;

// Group colour accents for badges and cards.
export const GROUP_STYLES = {
  Tech: "bg-sky-50 text-sky-700 border-sky-200",
  Business: "bg-amber-50 text-amber-700 border-amber-200",
  General: "bg-lav-50 text-lav-700 border-lav-200",
};

// Report section labels. New reports carry their profession's labels in
// report.sectionLabels; older reports fall back to these defaults.
const DEFAULT_SECTION_LABELS = {
  technicalEvaluation: "Technical Skills",
  problemSolving: "Problem Solving",
  communication: "Communication",
  behavioralPerformance: "Behavioral",
  jobFit: "Job Fit",
};

export const sectionLabel = (report, key) =>
  report?.sectionLabels?.[key] || DEFAULT_SECTION_LABELS[key] || key;

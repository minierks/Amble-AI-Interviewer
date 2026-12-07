import { useLocation, useParams } from "react-router-dom";
import CandidateEndScreen from "../components/interview/CandidateEndScreen";

/**
 * MyReport — a logged-in student's report for one interview.
 * Reached right after the interview ends, or later from the student dashboard.
 */
const MyReport = () => {
  const { id } = useParams();
  const { state } = useLocation();

  return (
    <CandidateEndScreen
      interviewId={id}
      candidateName={state?.candidateName ?? null}
      durationSeconds={state?.durationSeconds ?? null}
    />
  );
};

export default MyReport;

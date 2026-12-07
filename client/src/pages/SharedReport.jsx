import { useParams } from "react-router-dom";
import CandidateEndScreen from "../components/interview/CandidateEndScreen";

/** Public, read-only candidate report opened from a link the interviewer shared. */
const SharedReport = () => {
  const { token } = useParams();
  return <CandidateEndScreen shareToken={token} />;
};

export default SharedReport;

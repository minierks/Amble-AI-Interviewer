import { useState } from "react";
import { FiShare2, FiCopy, FiTrash2, FiLink } from "react-icons/fi";
import toast from "react-hot-toast";
import Button from "../ui/Button";
import Modal from "../ui/Modal";
import { createReportShareLink, revokeReportShareLink } from "../../services/interview.service";
import { getClientOrigin } from "../../lib/clientUrl";

/**
 * Interviewer: create a read-only link to the candidate report that anyone
 * (e.g. the student) can open without an account. Can be revoked at any time.
 */
const ShareReportButton = ({ interviewId, initialToken = null, size = "md", variant = "secondary" }) => {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState(initialToken);
  const [busy, setBusy] = useState(false);
  const link = token ? `${getClientOrigin()}/shared/${token}` : "";

  const openAndCreate = async () => {
    setOpen(true);
    if (token) return;
    setBusy(true);
    try {
      const data = await createReportShareLink(interviewId);
      setToken(data.token);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not create a share link");
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Share link copied");
    } catch {
      toast.error("Could not copy — select the link and copy it manually");
    }
  };

  const revoke = async () => {
    setBusy(true);
    try {
      await revokeReportShareLink(interviewId);
      setToken(null);
      setOpen(false);
      toast.success("Share link revoked — the old link no longer works");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not revoke the link");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant={variant} size={size} icon={FiShare2} onClick={openAndCreate}>
        Share report
      </Button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Share candidate report">
        <div className="space-y-4">
          <p className="text-sm text-ink-600">
            Anyone with this link can view the candidate report and download its PDF — no account needed.
            Your interviewer report and analytics stay private.
          </p>
          {busy && !token ? (
            <div className="h-11 animate-pulse rounded-xl bg-lav-50" />
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-ink-100 bg-lav-50 px-3 py-2.5">
              <FiLink className="h-4 w-4 shrink-0 text-lav-600" />
              <input
                readOnly
                value={link}
                onFocus={(e) => e.target.select()}
                className="flex-1 bg-transparent font-mono text-xs text-ink-700 focus:outline-none"
                aria-label="Share link"
              />
              <Button size="sm" icon={FiCopy} onClick={copy} disabled={!token}>
                Copy
              </Button>
            </div>
          )}
          <div className="flex justify-between">
            <Button variant="danger" size="sm" icon={FiTrash2} onClick={revoke} disabled={!token || busy}>
              Revoke link
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};

export default ShareReportButton;

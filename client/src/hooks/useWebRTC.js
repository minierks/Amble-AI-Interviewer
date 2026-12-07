import { useEffect, useRef, useState } from "react";
import { getSocket } from "../socket/socket";

const configuredIceServers = import.meta.env.VITE_ICE_SERVERS;
const parseIceServers = () => {
  if (!configuredIceServers) {
    return [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun.cloudflare.com:3478" },
    ];
  }
  try {
    const servers = JSON.parse(configuredIceServers);
    if (
      !Array.isArray(servers) ||
      servers.length === 0 ||
      servers.some((server) =>
        !server ||
        !(typeof server.urls === "string" || Array.isArray(server.urls)) ||
        (Array.isArray(server.urls) && (server.urls.length === 0 || server.urls.some((url) => typeof url !== "string")))
      )
    ) {
      throw new Error("expected a non-empty array of ICE server objects with urls");
    }
    return servers;
  } catch (error) {
    throw new Error(`Invalid VITE_ICE_SERVERS configuration: ${error.message}`);
  }
};
const rtcConfig = {
  iceServers: parseIceServers(),
};

const OFFER_REQUEST_INTERVAL_MS = 2000;

/**
 * useWebRTC — one RTCPeerConnection for a 1-on-1 interview.
 *
 * Signaling protocol (relayed by the server to the other person in the room):
 *  - The interviewer is always the offerer and owns the audio+video transceivers.
 *  - The candidate is the answerer. It creates NO transceivers of its own; it
 *    attaches its camera/mic to the transceivers created by the offer. (Extra
 *    answerer-side transceivers are never matched to the offer, so media put on
 *    them would silently go nowhere.)
 *  - The candidate asks for an offer ("webrtc-request-offer") and repeats the
 *    request every 2 s until one arrives, so a message sent before the other
 *    side's listeners were ready is never fatal.
 *  - When the other participant leaves, the connection is rebuilt from scratch
 *    so a refresh/rejoin on either side reconnects cleanly.
 */
export const useWebRTC = ({ interviewId, user, localStream, connectionState, roomState }) => {
  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(localStream);
  const [remoteStream, setRemoteStream] = useState(null);
  const [webrtcStatus, setWebrtcStatus] = useState("new");
  const [pcReady, setPcReady] = useState(false);
  const [peerEpoch, setPeerEpoch] = useState(0);
  const pendingCandidates = useRef([]);
  const offerOnReady = useRef(false);
  const hadPeer = useRef(false);

  const isInterviewer = user?.role === "interviewer";
  localStreamRef.current = localStream;

  // ─── Effect 1: create the PeerConnection + wire signaling ─────────────
  useEffect(() => {
    if (!interviewId || !user || connectionState !== "joined") return;
    const socket = getSocket();
    if (!socket) return;

    const pc = new RTCPeerConnection(rtcConfig);
    peerConnectionRef.current = pc;
    pendingCandidates.current = [];
    let remoteTracks = [];
    let lastOfferAt = 0;

    if (isInterviewer) {
      // Offerer negotiates both directions up front, so camera/mic can be
      // attached later with replaceTrack (no renegotiation needed).
      const outgoing = new MediaStream();
      for (const kind of ["audio", "video"]) {
        pc.addTransceiver(kind, { direction: "sendrecv", streams: [outgoing] });
      }
    }

    pc.oniceconnectionstatechange = () => {
      console.log("[WebRTC] ICE state:", pc.iceConnectionState);
      setWebrtcStatus(pc.iceConnectionState);
      socket.emit("webrtc-status", { interviewId, state: pc.iceConnectionState });
      // Diagnostics: report whether the call is direct or relayed through TURN.
      if (pc.iceConnectionState === "connected") {
        pc.getStats().then((stats) => {
          let pair = null;
          stats.forEach((r) => {
            if (r.type === "transport" && r.selectedCandidatePairId) pair = stats.get(r.selectedCandidatePairId);
          });
          const local = pair && stats.get(pair.localCandidateId)?.candidateType;
          const remote = pair && stats.get(pair.remoteCandidateId)?.candidateType;
          if (local) {
            const route = local === "relay" || remote === "relay" ? "relay" : "direct";
            socket.emit("webrtc-status", { interviewId, state: `route:${route}` });
          }
        }).catch(() => {});
      }
    };

    pc.ontrack = (event) => {
      if (!remoteTracks.some((t) => t.id === event.track.id)) {
        remoteTracks = [...remoteTracks, event.track];
      }
      setRemoteStream(new MediaStream(remoteTracks));
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit("webrtc-ice-candidate", { interviewId, candidate: event.candidate.toJSON() });
      }
    };

    const flushCandidates = async () => {
      for (const c of pendingCandidates.current) {
        try {
          await pc.addIceCandidate(c);
        } catch (err) {
          console.warn("[WebRTC] Dropped ICE candidate:", err.message);
        }
      }
      pendingCandidates.current = [];
    };

    // Put the local camera/mic on the negotiated transceivers.
    const attachLocalTracks = async () => {
      const stream = localStreamRef.current;
      for (const transceiver of pc.getTransceivers()) {
        const kind = transceiver.receiver.track.kind;
        const track = stream?.getTracks().find((t) => t.kind === kind) || null;
        transceiver.direction = "sendrecv";
        if (track && transceiver.sender.track !== track) {
          await transceiver.sender.replaceTrack(track);
        }
      }
    };

    // ── Interviewer: create (or re-create) the offer ──
    const sendOffer = async () => {
      try {
        if (pc.signalingState === "have-local-offer") {
          await pc.setLocalDescription({ type: "rollback" });
        }
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        lastOfferAt = Date.now();
        socket.emit("webrtc-offer", { interviewId, offer });
        console.log("[WebRTC] Offer sent");
      } catch (err) {
        console.error("[WebRTC] Could not create offer:", err);
      }
    };

    const handleOfferRequest = () => {
      if (!isInterviewer) return;
      if (pc.remoteDescription) {
        // The candidate rebuilt its connection (refresh/rejoin): start over.
        offerOnReady.current = true;
        setPeerEpoch((e) => e + 1);
        return;
      }
      // An offer is already on its way; repeated requests just mean it hasn't arrived yet.
      if (pc.signalingState === "have-local-offer" && Date.now() - lastOfferAt < 4000) return;
      sendOffer();
    };

    // ── Candidate: answer the interviewer's offer ──
    const handleOffer = async ({ offer }) => {
      if (isInterviewer) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await attachLocalTracks();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("webrtc-answer", { interviewId, answer });
        console.log("[WebRTC] Answer sent");
        await flushCandidates();
      } catch (err) {
        console.error("[WebRTC] Error handling offer:", err);
      }
    };

    const handleAnswer = async ({ answer }) => {
      if (!isInterviewer || pc.signalingState !== "have-local-offer") return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        await flushCandidates();
      } catch (err) {
        console.error("[WebRTC] Error handling answer:", err);
      }
    };

    const handleIceCandidate = async ({ candidate }) => {
      const ice = new RTCIceCandidate(candidate);
      if (!pc.remoteDescription) {
        pendingCandidates.current.push(ice);
        return;
      }
      try {
        await pc.addIceCandidate(ice);
      } catch (err) {
        console.warn("[WebRTC] Dropped ICE candidate:", err.message);
      }
    };

    socket.on("webrtc-offer", handleOffer);
    socket.on("webrtc-answer", handleAnswer);
    socket.on("webrtc-ice-candidate", handleIceCandidate);
    socket.on("webrtc-request-offer", handleOfferRequest);

    if (isInterviewer) {
      attachLocalTracks();
      if (offerOnReady.current) {
        offerOnReady.current = false;
        sendOffer();
      }
    }
    setPcReady(true);

    return () => {
      socket.off("webrtc-offer", handleOffer);
      socket.off("webrtc-answer", handleAnswer);
      socket.off("webrtc-ice-candidate", handleIceCandidate);
      socket.off("webrtc-request-offer", handleOfferRequest);
      pc.close();
      peerConnectionRef.current = null;
      pendingCandidates.current = [];
      setPcReady(false);
      setRemoteStream(null);
      setWebrtcStatus("new");
    };
  }, [interviewId, user?.id, user?.role, connectionState, peerEpoch]);

  // ─── Effect 2: camera/mic became available (or changed) ───────────────
  useEffect(() => {
    const pc = peerConnectionRef.current;
    if (!pc || !localStream) return;
    for (const transceiver of pc.getTransceivers()) {
      const track = localStream.getTracks().find((t) => t.kind === transceiver.receiver.track.kind);
      if (track && transceiver.sender.track !== track) {
        transceiver.sender.replaceTrack(track).catch((err) =>
          console.error(`[WebRTC] Failed to attach local ${track.kind}:`, err)
        );
      }
    }
  }, [localStream, pcReady]);

  // ─── Effect 3: candidate keeps asking for an offer until it gets one ──
  const otherParticipants = [
    ...new Map((roomState?.participants || []).filter((p) => p.userId !== user?.id).map((p) => [p.userId, p])).values(),
  ];
  const interviewerPresent = otherParticipants.some((p) => p.role === "interviewer");

  useEffect(() => {
    if (isInterviewer || !pcReady || !interviewerPresent) return;
    const pc = peerConnectionRef.current;
    const socket = getSocket();
    if (!pc || !socket) return;

    const ask = () => {
      if (pc.remoteDescription || pc.signalingState === "closed") return;
      socket.emit("webrtc-request-offer", { interviewId });
    };
    ask();
    const timer = setInterval(ask, OFFER_REQUEST_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isInterviewer, pcReady, interviewerPresent, interviewId, peerEpoch]);

  // ─── Effect 4: other person left → rebuild a clean connection ─────────
  const otherCount = otherParticipants.length;
  useEffect(() => {
    if (otherCount > 0) {
      hadPeer.current = true;
      return;
    }
    if (hadPeer.current) {
      hadPeer.current = false;
      setPeerEpoch((e) => e + 1);
    }
  }, [otherCount]);

  return { remoteStream, webrtcStatus };
};

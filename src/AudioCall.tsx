import React, { useState, useRef, useEffect } from "react";
import { Socket } from "socket.io-client";

interface AudioCallProps {
  socket: Socket;
  currentUserId: string;
  friendId: string;
  friendName?: string;
}

const AudioCall: React.FC<AudioCallProps> = ({
  socket,
  currentUserId,
  friendId,
  friendName = "User",
}) => {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [inCall, setInCall] = useState(false);
  const [receivingCall, setReceivingCall] = useState(false);
  const [caller, setCaller] = useState<string>("");
  const [callerSignal, setCallerSignal] = useState<any>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<string>("Disconnected");
  const [isJoined, setIsJoined] = useState<boolean>(false);
  const [callDuration, setCallDuration] = useState<number>(0);
  const [showCallScreen, setShowCallScreen] = useState(false);

  const localAudioRef = useRef<HTMLAudioElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const callTimerRef = useRef<NodeJS.Timeout>();

  // Join room only once
  useEffect(() => {
    if (socket && currentUserId) {
      socket.emit("join", currentUserId);
      socket.on("joined", () => setIsJoined(true));
      return () => {
        socket.off("joined");
      };
    }
  }, [socket, currentUserId]);

  // WebRTC listeners
  useEffect(() => {
    if (!socket) return;

    socket.on("callUser", (data: any) => {
      setReceivingCall(true);
      setCaller(data.from);
      setCallerSignal(data.offer);
      setShowCallScreen(true);
    });

    socket.on("answerCall", async (data: any) => {
      if (peerConnection.current && data.answer) {
        await peerConnection.current.setRemoteDescription(
          new RTCSessionDescription(data.answer)
        );
      }
    });

    socket.on("iceCandidate", async (data: any) => {
      if (peerConnection.current && data.candidate) {
        await peerConnection.current.addIceCandidate(
          new RTCIceCandidate(data.candidate)
        );
      }
    });

    socket.on("endCall", () => {
      endCall();
      setShowCallScreen(false);
    });

    return () => {
      socket.off("callUser");
      socket.off("answerCall");
      socket.off("iceCandidate");
      socket.off("endCall");
    };
  }, [socket, friendId]);

  // Call timer
  useEffect(() => {
    if (inCall && connectionStatus === "connected") {
      callTimerRef.current = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    } else {
      clearInterval(callTimerRef.current);
    }

    return () => clearInterval(callTimerRef.current);
  }, [inCall, connectionStatus]);

  // Audio element handlers
  useEffect(() => {
    if (localAudioRef.current && localStream) {
      localAudioRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteAudioRef.current && remoteStream) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.play().catch(() => {});
    }
  }, [remoteStream]);

  const setupPeerConnection = () => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        {
          urls: "turn:openrelay.metered.ca:80",
          username: "openrelayproject",
          credential: "openrelayproject",
        },
      ],
    });

    pc.oniceconnectionstatechange = () => {
      setConnectionStatus(pc.iceConnectionState);
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit("iceCandidate", {
          to: friendId,
          from: currentUserId,
          candidate: event.candidate,
        });
      }
    };

    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0]);
      }
    };

    return pc;
  };

  const getAudioStream = async (): Promise<MediaStream> => {
    return await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  };

  const startCall = async () => {
    try {
      const stream = await getAudioStream();
      setLocalStream(stream);

      const pc = setupPeerConnection();
      peerConnection.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      socket.emit("callUser", {
        to: friendId,
        from: currentUserId,
        offer: offer,
      });

      setInCall(true);
      setShowCallScreen(true);
      setCallDuration(0);
    } catch (err) {
      console.error("Failed to start call:", err);
    }
  };

  const answerCall = async () => {
    try {
      const stream = await getAudioStream();
      setLocalStream(stream);

      const pc = setupPeerConnection();
      peerConnection.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(callerSignal));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socket.emit("answerCall", {
        to: caller,
        from: currentUserId,
        answer: answer,
      });

      setInCall(true);
      setReceivingCall(false);
      setCallDuration(0);
    } catch (err) {
      console.error("Failed to answer call:", err);
    }
  };

  const endCall = () => {
    if (peerConnection.current) {
      peerConnection.current.close();
      peerConnection.current = null;
    }

    localStream?.getTracks().forEach((track) => track.stop());
    remoteStream?.getTracks().forEach((track) => track.stop());

    setLocalStream(null);
    setRemoteStream(null);
    setInCall(false);
    setReceivingCall(false);
    setConnectionStatus("Disconnected");
    setCallDuration(0);
    setShowCallScreen(false);

    socket.emit("endCall", { to: friendId, from: currentUserId });
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs
      .toString()
      .padStart(2, "0")}`;
  };

  const declineCall = () => {
    setReceivingCall(false);
    setShowCallScreen(false);
    socket.emit("endCall", { to: caller, from: currentUserId });
  };

  // Hidden audio elements
  return (
    <>
      <audio ref={localAudioRef} autoPlay muted playsInline />
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Call Button in Chat Header */}
      {!showCallScreen && (
        <button
          onClick={startCall}
          disabled={!isJoined}
          className="p-2 text-green-600 hover:bg-green-50 rounded-full transition-colors duration-200"
          title="Audio Call"
        >
          <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
            <path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" />
          </svg>
        </button>
      )}

      {/* Incoming Call Screen */}
      {showCallScreen && receivingCall && (
        <div className="fixed inset-0 bg-green-500 z-50 flex flex-col items-center justify-center text-white">
          {/* Profile Picture */}
          <div className="w-32 h-32 bg-white bg-opacity-20 rounded-full flex items-center justify-center mb-8">
            <div className="w-28 h-28 bg-white bg-opacity-30 rounded-full flex items-center justify-center">
              <span className="text-4xl">
                {friendName.charAt(0).toUpperCase()}
              </span>
            </div>
          </div>

          {/* Caller Info */}
          <h2 className="text-3xl font-light mb-2">{friendName}</h2>
          <p className="text-xl opacity-90 mb-8">Incoming audio call...</p>

          {/* Call Duration would show here for active calls */}

          {/* Call Buttons */}
          <div className="flex space-x-8">
            {/* Decline Button */}
            <button
              onClick={declineCall}
              className="w-16 h-16 bg-red-500 rounded-full flex items-center justify-center hover:bg-red-600 transition-colors"
            >
              <svg viewBox="0 0 24 24" width="28" height="28" fill="white">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 13.59L15.59 17 12 13.41 8.41 17 7 15.59 10.59 12 7 8.41 8.41 7 12 10.59 15.59 7 17 8.41 13.41 12 17 15.59z" />
              </svg>
            </button>

            {/* Answer Button */}
            <button
              onClick={answerCall}
              className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center hover:bg-green-600 transition-colors"
            >
              <svg viewBox="0 0 24 24" width="28" height="28" fill="white">
                <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56-.35-.12-.74-.03-1.01.24l-1.57 1.97c-2.83-1.35-5.48-3.9-6.89-6.83l1.95-1.66c.27-.28.35-.67.24-1.02-.37-1.11-.56-2.3-.56-3.53 0-.54-.45-.99-.99-.99H4.19C3.65 3 3 3.24 3 3.99 3 13.28 10.73 21 20.01 21c.71 0 .99-.63.99-1.18v-3.45c0-.54-.45-.99-.99-.99z" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Outgoing/Active Call Screen */}
      {showCallScreen && inCall && !receivingCall && (
        <div className="fixed inset-0 bg-gray-900 z-50 flex flex-col items-center justify-center text-white">
          {/* Profile Picture */}
          <div className="w-32 h-32 bg-green-500 rounded-full flex items-center justify-center mb-8">
            <span className="text-4xl text-white">
              {friendName.charAt(0).toUpperCase()}
            </span>
          </div>

          {/* Call Info */}
          <h2 className="text-3xl font-light mb-2">{friendName}</h2>

          {/* Call Status */}
          <div className="mb-8 text-center">
            {connectionStatus === "connected" ? (
              <div>
                <p className="text-xl text-green-400">
                  {formatTime(callDuration)}
                </p>
                <p className="text-sm opacity-75 mt-1">Audio call</p>
              </div>
            ) : (
              <div>
                <p className="text-xl opacity-90">
                  {connectionStatus === "checking"
                    ? "Connecting..."
                    : "Calling..."}
                </p>
                <div className="flex space-x-1 justify-center mt-2">
                  <div
                    className="w-1 h-4 bg-white rounded animate-bounce"
                    style={{ animationDelay: "0ms" }}
                  ></div>
                  <div
                    className="w-1 h-4 bg-white rounded animate-bounce"
                    style={{ animationDelay: "150ms" }}
                  ></div>
                  <div
                    className="w-1 h-4 bg-white rounded animate-bounce"
                    style={{ animationDelay: "300ms" }}
                  ></div>
                </div>
              </div>
            )}
          </div>

          {/* Audio Visualizer (when connected) */}
          {connectionStatus === "connected" && remoteStream && (
            <div className="w-48 h-8 flex items-end justify-center space-x-1 mb-8">
              {[1, 2, 3, 4, 5, 4, 3, 2, 1].map((height, index) => (
                <div
                  key={index}
                  className="w-2 bg-green-400 rounded-t animate-pulse"
                  style={{
                    height: `${height * 4}px`,
                    animationDelay: `${index * 100}ms`,
                    animationDuration: "800ms",
                  }}
                />
              ))}
            </div>
          )}

          {/* Call Buttons */}
          <div className="flex space-x-8">
            {/* End Call Button */}
            <button
              onClick={endCall}
              className="w-16 h-16 bg-red-500 rounded-full flex items-center justify-center hover:bg-red-600 transition-colors transform hover:scale-105"
            >
              <svg viewBox="0 0 24 24" width="28" height="28" fill="white">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 13.59L15.59 17 12 13.41 8.41 17 7 15.59 10.59 12 7 8.41 8.41 7 12 10.59 15.59 7 17 8.41 13.41 12 17 15.59z" />
              </svg>
            </button>
          </div>

          {/* Additional Options */}
          <div className="mt-8 flex space-x-6 opacity-75">
            <button className="flex flex-col items-center text-sm">
              <div className="w-10 h-10 bg-gray-700 rounded-full flex items-center justify-center mb-1">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="white">
                  <path d="M18.5 12c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z" />
                </svg>
              </div>
              <span>Speaker</span>
            </button>

            <button className="flex flex-col items-center text-sm">
              <div className="w-10 h-10 bg-gray-700 rounded-full flex items-center justify-center mb-1">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="white">
                  <path d="M12 14c1.66 0 2.99-1.34 2.99-3L15 5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z" />
                </svg>
              </div>
              <span>Mute</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default AudioCall;

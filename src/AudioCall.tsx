import React, { useState, useRef, useEffect } from "react";
import { Socket } from "socket.io-client";

interface AudioCallProps {
  socket: Socket;
  currentUserId: string;
  friendId: string;
}

const AudioCall: React.FC<AudioCallProps> = ({
  socket,
  currentUserId,
  friendId,
}) => {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [inCall, setInCall] = useState(false);
  const [receivingCall, setReceivingCall] = useState(false);
  const [caller, setCaller] = useState<string>("");
  const [callerSignal, setCallerSignal] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<string>("Disconnected");
  const [isJoined, setIsJoined] = useState<boolean>(false);
  const [iceConnectionState, setIceConnectionState] = useState<string>("");
  const [retryCount, setRetryCount] = useState(0);

  const localAudioRef = useRef<HTMLAudioElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const connectionTimeoutRef = useRef<NodeJS.Timeout>();

  // Join room only once
  useEffect(() => {
    if (socket && currentUserId) {
      console.log("🎯 Joining room for calls:", currentUserId);
      socket.emit("join", currentUserId);

      socket.on("joined", (data) => {
        console.log("✅ Ready for calls in room:", data.room);
        setIsJoined(true);
      });

      return () => {
        socket.off("joined");
      };
    }
  }, [socket, currentUserId]);

  // WebRTC listeners
  useEffect(() => {
    if (!socket) return;

    console.log("🎯 Setting up call listeners for friend:", friendId);

    const handleCallUser = (data: any) => {
      console.log("📞 INCOMING CALL from:", data.from);
      setReceivingCall(true);
      setCaller(data.from);
      setCallerSignal(data.offer);
    };

    const handleAnswerCall = async (data: any) => {
      console.log("✅ CALL ANSWERED by:", data.from);
      if (peerConnection.current && data.answer) {
        try {
          await peerConnection.current.setRemoteDescription(
            new RTCSessionDescription(data.answer)
          );
          console.log("✅ Remote description set successfully");
        } catch (err) {
          console.error("❌ Error setting remote description:", err);
        }
      }
    };

    const handleIceCandidate = async (data: any) => {
      console.log("📨 Received ICE candidate from:", data.from);
      if (peerConnection.current && data.candidate) {
        try {
          await peerConnection.current.addIceCandidate(
            new RTCIceCandidate(data.candidate)
          );
          console.log("✅ ICE candidate added successfully");
        } catch (err) {
          console.error("❌ Error adding ICE candidate:", err);
        }
      }
    };

    const handleEndCall = () => {
      console.log("📞 Call ended by remote user");
      endCall();
    };

    socket.on("callUser", handleCallUser);
    socket.on("answerCall", handleAnswerCall);
    socket.on("iceCandidate", handleIceCandidate);
    socket.on("endCall", handleEndCall);

    return () => {
      socket.off("callUser", handleCallUser);
      socket.off("answerCall", handleAnswerCall);
      socket.off("iceCandidate", handleIceCandidate);
      socket.off("endCall", handleEndCall);
    };
  }, [socket, friendId]);

  // Audio element handlers
  useEffect(() => {
    if (localAudioRef.current && localStream) {
      console.log("🔊 Setting local audio stream");
      localAudioRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteAudioRef.current && remoteStream) {
      console.log("🔊 Setting remote audio stream");
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1.0;

      // Auto-play with retry
      const playAudio = () => {
        if (remoteAudioRef.current) {
          remoteAudioRef.current.play().catch((err) => {
            console.log("🔇 Auto-play prevented, will retry...");
            setTimeout(playAudio, 500);
          });
        }
      };
      playAudio();
    }
  }, [remoteStream]);

  const createPeerConnection = () => {
    console.log("🔧 Creating peer connection with enhanced TURN servers");

    const pc = new RTCPeerConnection({
      iceServers: [
        // STUN servers
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" },
        { urls: "stun:stun3.l.google.com:19302" },
        { urls: "stun:stun4.l.google.com:19302" },

        // Multiple reliable TURN servers for cross-network connectivity
        {
          urls: [
            "turn:openrelay.metered.ca:80",
            "turn:openrelay.metered.ca:443",
            "turn:openrelay.metered.ca:443?transport=tcp",
          ],
          username: "openrelayproject",
          credential: "openrelayproject",
        },
        {
          urls: [
            "turn:global.turn.twilio.com:3478?transport=udp",
            "turn:global.turn.twilio.com:3478?transport=tcp",
            "turn:global.turn.twilio.com:443?transport=tcp",
          ],
          username: "test", // Twilio test credentials
          credential: "test",
        },
        {
          urls: "turn:turn.bistri.com:80",
          username: "homeo",
          credential: "homeo",
        },
        {
          urls: "turn:turn.anyfirewall.com:443?transport=tcp",
          username: "webrtc",
          credential: "webrtc",
        },
      ],
      iceTransportPolicy: "all", // Use both relay and host candidates
      iceCandidatePoolSize: 10,
      bundlePolicy: "max-bundle",
      rtcpMuxPolicy: "require",
    });

    // Enhanced ICE event handling
    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      console.log("🧊 ICE connection state:", state);
      setConnectionStatus(state);
      setIceConnectionState(state);

      if (state === "connected" || state === "completed") {
        console.log("🎉 PEERS CONNECTED SUCCESSFULLY!");
        clearTimeout(connectionTimeoutRef.current);
        setRetryCount(0);
        setError(null);
      } else if (state === "failed" || state === "disconnected") {
        console.error(`❌ ICE ${state}, retry count: ${retryCount}`);

        if (retryCount < 3) {
          setTimeout(() => {
            restartIceConnection();
          }, 2000 * (retryCount + 1));
        } else {
          setError(
            "Connection failed between networks. This usually happens due to firewall restrictions. Try using the same WiFi network or check firewall settings."
          );
        }
      }
    };

    pc.onicegatheringstatechange = () => {
      console.log("📊 ICE gathering state:", pc.iceGatheringState);
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        console.log(
          "📨 Sending ICE candidate (type:",
          event.candidate.type,
          ") to:",
          friendId
        );
        socket.emit("iceCandidate", {
          to: friendId,
          from: currentUserId,
          candidate: event.candidate,
        });
      } else {
        console.log("✅ All ICE candidates gathered");
      }
    };

    pc.ontrack = (event) => {
      console.log("🎵 Received remote track:", event.track.kind);
      if (event.streams && event.streams[0]) {
        const remoteStream = event.streams[0];
        setRemoteStream(remoteStream);
        console.log(
          "✅ Remote stream ready with",
          remoteStream.getTracks().length,
          "tracks"
        );
      }
    };

    pc.onsignalingstatechange = () => {
      console.log("📡 Signaling state:", pc.signalingState);
    };

    pc.onconnectionstatechange = () => {
      console.log("🔗 Connection state:", pc.connectionState);
    };

    return pc;
  };

  const restartIceConnection = () => {
    console.log("🔄 Restarting ICE connection, attempt:", retryCount + 1);
    setRetryCount((prev) => prev + 1);

    if (peerConnection.current) {
      try {
        // Create new offer with iceRestart
        peerConnection.current
          .createOffer({ iceRestart: true })
          .then((offer) => {
            console.log("🔄 Created new offer for ICE restart");
            return peerConnection.current!.setLocalDescription(offer);
          })
          .then(() => {
            console.log("🔄 Sending renewed offer");
            socket.emit("callUser", {
              to: friendId,
              from: currentUserId,
              offer: peerConnection.current!.localDescription,
            });
          })
          .catch((err) => {
            console.error("❌ ICE restart failed:", err);
          });
      } catch (err) {
        console.error("❌ Error during ICE restart:", err);
      }
    }
  };

  const getAudioStream = async (): Promise<MediaStream> => {
    try {
      console.log("🎤 Requesting microphone access...");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 48000,
        },
        video: false,
      });

      console.log("✅ Microphone access granted");
      return stream;
    } catch (err: any) {
      console.error("❌ Microphone access failed:", err);
      if (err.name === "NotAllowedError") {
        throw new Error(
          "Microphone permission denied. Please allow microphone access."
        );
      } else if (err.name === "NotFoundError") {
        throw new Error("No microphone found.");
      } else {
        throw new Error("Failed to access microphone: " + err.message);
      }
    }
  };

  const startCall = async () => {
    try {
      setError(null);
      setRetryCount(0);
      setRemoteStream(null);
      console.log("🟢 STARTING CALL to:", friendId);

      if (!isJoined) {
        throw new Error("Not connected to server. Please wait...");
      }

      const stream = await getAudioStream();
      setLocalStream(stream);

      const pc = createPeerConnection();
      peerConnection.current = pc;

      // Add all audio tracks to peer connection
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
        console.log("➕ Added local track:", track.kind);
      });

      // Set connection timeout
      connectionTimeoutRef.current = setTimeout(() => {
        if (
          pc.iceConnectionState !== "connected" &&
          pc.iceConnectionState !== "completed"
        ) {
          console.warn("⏰ Connection timeout - network issues detected");
          setError(
            "Connection timeout. This usually happens when connecting between different networks. Try these solutions:\n1. Connect both devices to the same WiFi\n2. Check firewall settings\n3. Try using a VPN\n4. Ensure both devices have stable internet"
          );
        }
      }, 20000);

      // Create and set local offer
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: false,
      });

      console.log("📝 Created offer");
      await pc.setLocalDescription(offer);

      // Send offer to other user
      console.log("📨 SENDING OFFER to:", friendId);
      socket.emit("callUser", {
        to: friendId,
        from: currentUserId,
        offer: offer,
      });

      setInCall(true);
      console.log("✅ Call initiated successfully");
    } catch (err) {
      console.error("❌ Error starting call:", err);
      setError(err instanceof Error ? err.message : "Failed to start call");
      clearTimeout(connectionTimeoutRef.current);
    }
  };

  const answerCall = async () => {
    try {
      setError(null);
      setRetryCount(0);
      setRemoteStream(null);
      console.log("🟡 ANSWERING CALL from:", caller);

      if (!isJoined) {
        throw new Error("Not connected to server. Please wait...");
      }

      const stream = await getAudioStream();
      setLocalStream(stream);

      const pc = createPeerConnection();
      peerConnection.current = pc;

      // Add all audio tracks to peer connection
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
        console.log("➕ Added local track:", track.kind);
      });

      // Set connection timeout for answerer too
      connectionTimeoutRef.current = setTimeout(() => {
        if (
          pc.iceConnectionState !== "connected" &&
          pc.iceConnectionState !== "completed"
        ) {
          console.warn("⏰ Connection timeout - network issues detected");
          setError("Connection timeout. Network connectivity issue detected.");
        }
      }, 20000);

      // Set remote description from offer
      console.log("📝 Setting remote description from offer");
      await pc.setRemoteDescription(new RTCSessionDescription(callerSignal));

      // Create and set local answer
      const answer = await pc.createAnswer();
      console.log("📝 Created answer");
      await pc.setLocalDescription(answer);

      // Send answer to caller
      console.log("📨 SENDING ANSWER to:", caller);
      socket.emit("answerCall", {
        to: caller,
        from: currentUserId,
        answer: answer,
      });

      setInCall(true);
      setReceivingCall(false);
      console.log("✅ Call answered successfully");
    } catch (err) {
      console.error("❌ Error answering call:", err);
      setError(err instanceof Error ? err.message : "Failed to answer call");
      clearTimeout(connectionTimeoutRef.current);
    }
  };

  const endCall = () => {
    console.log("🔴 ENDING CALL");

    clearTimeout(connectionTimeoutRef.current);

    if (peerConnection.current) {
      peerConnection.current.close();
      peerConnection.current = null;
    }

    // Stop all tracks
    localStream?.getTracks().forEach((track) => track.stop());
    remoteStream?.getTracks().forEach((track) => track.stop());

    setLocalStream(null);
    setRemoteStream(null);
    setInCall(false);
    setReceivingCall(false);
    setConnectionStatus("Disconnected");
    setIceConnectionState("");
    setRetryCount(0);

    // Notify the other user
    socket.emit("endCall", { to: friendId, from: currentUserId });
    console.log("✅ Call ended");
  };

  const handleUserInteraction = () => {
    // Force audio playback on user interaction
    if (remoteAudioRef.current) {
      remoteAudioRef.current.play().catch((err) => {
        console.log("🔇 Audio play needed user interaction");
      });
    }
  };

  return (
    <div
      onClick={handleUserInteraction}
      className="flex flex-col items-center space-y-3 p-4 bg-white rounded-lg shadow-md border border-gray-200 min-w-[280px]"
    >
      {/* Hidden audio elements */}
      <audio ref={localAudioRef} autoPlay muted playsInline />
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Status Display */}
      <div className="w-full text-center space-y-2">
        <div
          className={`px-3 py-2 rounded-full text-sm font-semibold ${
            connectionStatus === "connected"
              ? "bg-green-100 text-green-800 border border-green-300"
              : connectionStatus === "connecting"
              ? "bg-yellow-100 text-yellow-800 border border-yellow-300"
              : connectionStatus === "checking"
              ? "bg-blue-100 text-blue-800 border border-blue-300"
              : "bg-gray-100 text-gray-800 border border-gray-300"
          }`}
        >
          {connectionStatus.toUpperCase()}
          {retryCount > 0 && ` (retry ${retryCount}/3)`}
        </div>

        <div className="flex justify-center space-x-4 text-xs">
          <div
            className={`px-2 py-1 rounded ${
              isJoined
                ? "bg-green-50 text-green-700"
                : "bg-yellow-50 text-yellow-700"
            }`}
          >
            Server: {isJoined ? "READY" : "CONNECTING..."}
          </div>
          <div
            className={`px-2 py-1 rounded ${
              remoteStream
                ? "bg-green-50 text-green-700"
                : "bg-red-50 text-red-700"
            }`}
          >
            Audio: {remoteStream ? "RECEIVED" : "WAITING"}
          </div>
        </div>
      </div>

      {/* Control Buttons */}
      <div className="flex flex-col items-center space-y-3 w-full">
        {!inCall && !receivingCall && (
          <button
            onClick={startCall}
            disabled={!isJoined}
            className="bg-green-500 hover:bg-green-600 disabled:bg-gray-400 text-white px-6 py-3 rounded-full transition-all flex items-center gap-2 w-full justify-center shadow-md disabled:cursor-not-allowed"
          >
            <span className="text-lg">📞</span>
            {isJoined ? "Start Call" : "Connecting..."}
          </button>
        )}

        {receivingCall && !inCall && (
          <div className="flex flex-col items-center space-y-3 w-full">
            <div className="bg-blue-50 p-4 rounded-lg text-center w-full border border-blue-200">
              <p className="text-blue-800 font-medium">Incoming Call!</p>
              <p className="text-sm text-blue-600">from {caller}</p>
            </div>
            <div className="flex space-x-3 w-full">
              <button
                onClick={answerCall}
                className="bg-green-500 hover:bg-green-600 text-white px-6 py-3 rounded-full transition-all flex items-center gap-2 flex-1 justify-center"
              >
                <span className="text-lg">✅</span>
                Answer
              </button>
              <button
                onClick={endCall}
                className="bg-red-500 hover:bg-red-600 text-white px-6 py-3 rounded-full transition-all flex items-center gap-2 flex-1 justify-center"
              >
                <span className="text-lg">❌</span>
                Decline
              </button>
            </div>
          </div>
        )}

        {inCall && (
          <div className="flex flex-col items-center space-y-3 w-full">
            <div
              className={`p-4 rounded-lg text-center w-full border ${
                connectionStatus === "connected" && remoteStream
                  ? "bg-green-50 border-green-200 text-green-800"
                  : "bg-yellow-50 border-yellow-200 text-yellow-800"
              }`}
            >
              <p className="font-medium">
                {connectionStatus === "connected" && remoteStream
                  ? "Call Connected"
                  : "Connecting..."}
              </p>
              <p className="text-sm">
                {connectionStatus === "connected" && remoteStream
                  ? "Audio connected"
                  : "Establishing connection..."}
              </p>
              {connectionStatus === "connected" && !remoteStream && (
                <p className="text-xs text-red-600 mt-1">
                  Waiting for audio from other user...
                </p>
              )}
            </div>
            <button
              onClick={endCall}
              className="bg-red-500 hover:bg-red-600 text-white px-6 py-3 rounded-full transition-all flex items-center gap-2 w-full justify-center shadow-md"
            >
              <span className="text-lg">🔴</span>
              End Call
            </button>

            {connectionStatus === "disconnected" && retryCount > 0 && (
              <button
                onClick={restartIceConnection}
                className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-full text-sm transition-all"
              >
                🔄 Retry Connection
              </button>
            )}
          </div>
        )}
      </div>

      {/* Error Display */}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded text-sm w-full">
          <strong>Network Issue:</strong>
          <div className="mt-1 text-xs">{error}</div>
          <div className="mt-2 text-xs">
            <strong>Quick fixes:</strong>
            <ul className="list-disc list-inside mt-1">
              <li>Connect both devices to same WiFi</li>
              <li>Check firewall/antivirus settings</li>
              <li>Try using mobile hotspot</li>
            </ul>
          </div>
        </div>
      )}

      {/* Network Info */}
      <div className="text-xs text-gray-500 space-y-1 bg-gray-50 p-3 rounded w-full">
        <div>Your ID: {currentUserId}</div>
        <div>Friend ID: {friendId}</div>
        <div>Local Audio: {localStream ? "✅" : "❌"}</div>
        <div>Remote Audio: {remoteStream ? "✅" : "❌"}</div>
        <div>ICE State: {iceConnectionState}</div>
        <div>Connection: {connectionStatus}</div>
      </div>
    </div>
  );
};

export default AudioCall;

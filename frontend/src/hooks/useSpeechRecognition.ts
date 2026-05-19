import { useEffect, useRef, useState } from "react";
import { cleanTranscript as formatTranscript } from "../utils/textFormatter";

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: {
      transcript: string;
    };
  }>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

type UseSpeechRecognitionOptions = {
  onTranscriptChange?: (transcript: string) => void;
};

function useSpeechRecognition(options: UseSpeechRecognitionOptions = {}) {
  const { onTranscriptChange } = options;
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const baseRawTranscriptRef = useRef<string>("");
  const userStoppedRef = useRef<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [rawTranscript, setRawTranscript] = useState<string>("");
  const [cleanTranscript, setCleanTranscript] = useState<string>("");
  const [voiceError, setVoiceError] = useState<string>("");
  const [voiceSupported, setVoiceSupported] = useState<boolean>(true);

  useEffect(() => {
    const SpeechRecognitionClass = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      setVoiceSupported(false);
      setVoiceError("Voice input not supported");
      return undefined;
    }

    const recognition = new SpeechRecognitionClass();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    recognition.onresult = (event) => {
      let interimRawText = "";

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcriptPart = result[0]?.transcript ?? "";

        if (result.isFinal) {
          baseRawTranscriptRef.current = `${baseRawTranscriptRef.current} ${transcriptPart}`.trim();
        } else {
          interimRawText += transcriptPart;
        }
      }

      const combinedRawTranscript = `${baseRawTranscriptRef.current} ${interimRawText}`.trim();
      const formattedTranscript = formatTranscript(combinedRawTranscript);

      setRawTranscript(combinedRawTranscript);
      setCleanTranscript(formattedTranscript);
      onTranscriptChange?.(formattedTranscript);
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setIsListening(false);
        setVoiceError("Microphone permission denied");
        return;
      }

      // Ignore transient errors; only show if truly critical
    };

    recognition.onstart = () => {
      setVoiceError("");
    };

    recognition.onend = () => {
      if (!userStoppedRef.current) {
        try {
          recognition.start();
        } catch {
          setIsListening(false);
        }
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;

    return () => {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onstart = null;
      recognition.onend = null;
      userStoppedRef.current = true;
      recognition.stop();
      recognitionRef.current = null;
    };
  }, [onTranscriptChange]);

  const startListening = (initialTranscript = ""): void => {
    const recognition = recognitionRef.current;

    if (!voiceSupported || !recognition) {
      setVoiceError("Voice input not supported");
      return;
    }

    if (isListening) {
      return;
    }

    userStoppedRef.current = false;
    baseRawTranscriptRef.current = initialTranscript;
    setRawTranscript(initialTranscript);
    setCleanTranscript(formatTranscript(initialTranscript));
    setVoiceError("");

    try {
      recognition.start();
      setIsListening(true);
    } catch {
      setVoiceError("Unable to start microphone");
      setIsListening(false);
    }
  };

  const stopListening = (): void => {
    const recognition = recognitionRef.current;

    if (!recognition || !isListening) {
      return;
    }

    userStoppedRef.current = true;
    recognition.stop();
    setIsListening(false);
  };

  const resetTranscript = (): void => {
    baseRawTranscriptRef.current = "";
    setRawTranscript("");
    setCleanTranscript("");
    setVoiceError("");
  };

  return {
    isListening,
    rawTranscript,
    cleanTranscript,
    voiceError,
    voiceSupported,
    startListening,
    stopListening,
    resetTranscript,
  };
}

export default useSpeechRecognition;

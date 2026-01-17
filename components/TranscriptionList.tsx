
import React, { useEffect, useRef } from 'react';
import { Transcription } from '../types';

interface TranscriptionListProps {
  transcriptions: Transcription[];
  currentInput: string;
  currentOutput: string;
}

const TranscriptionList: React.FC<TranscriptionListProps> = ({ 
  transcriptions, 
  currentInput, 
  currentOutput 
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcriptions, currentInput, currentOutput]);

  return (
    <div className="space-y-8 pb-4">
      {transcriptions.map((t, i) => (
        <div key={i} className={`flex flex-col ${t.role === 'user' ? 'items-end' : 'items-start'}`}>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-gray-600">
              {t.role === 'user' ? 'Biological Entity' : 'Logic Engine'}
            </span>
          </div>
          <div className={`
            max-w-[85%] p-4 rounded-xl text-sm leading-relaxed
            ${t.role === 'user' 
              ? 'bg-gray-900 text-gray-300 border border-gray-800' 
              : 'bg-white/5 text-white border border-white/10 italic shadow-lg'}
          `}>
            {t.text}
          </div>
        </div>
      ))}

      {/* Real-time streaming text */}
      {currentInput && (
        <div className="flex flex-col items-end animate-pulse">
          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-700 mb-2">Input Captured</span>
          <div className="max-w-[85%] p-4 rounded-xl text-sm leading-relaxed bg-gray-950 text-gray-500 border border-gray-900">
            {currentInput}
          </div>
        </div>
      )}

      {currentOutput && (
        <div className="flex flex-col items-start">
          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-700 mb-2">Generating Truth...</span>
          <div className="max-w-[85%] p-4 rounded-xl text-sm leading-relaxed bg-white/5 text-gray-300 border border-white/5 italic">
            {currentOutput}
          </div>
        </div>
      )}

      {transcriptions.length === 0 && !currentInput && !currentOutput && (
        <div className="h-full flex flex-col items-center justify-center opacity-20 text-center pt-20">
          <div className="w-12 h-[1px] bg-white mb-6" />
          <p className="text-xs uppercase tracking-[0.3em] font-light max-w-[200px]">
            Silence is the only objective reality until you speak.
          </p>
        </div>
      )}
      
      <div ref={bottomRef} />
    </div>
  );
};

export default TranscriptionList;

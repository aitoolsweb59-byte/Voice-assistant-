
import React from 'react';
import { SessionStatus } from '../types';

interface StatusIndicatorProps {
  status: SessionStatus;
}

const StatusIndicator: React.FC<StatusIndicatorProps> = ({ status }) => {
  const getStatusConfig = () => {
    switch (status) {
      case SessionStatus.ACTIVE:
        return { color: 'bg-white', label: 'Linked', pulse: true };
      case SessionStatus.CONNECTING:
        return { color: 'bg-yellow-500', label: 'Inverting Reality', pulse: true };
      case SessionStatus.ERROR:
        return { color: 'bg-red-500', label: 'Engine Malfunction', pulse: false };
      case SessionStatus.IDLE:
      default:
        return { color: 'bg-gray-800', label: 'Dormant', pulse: false };
    }
  };

  const config = getStatusConfig();

  return (
    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-gray-900 bg-black/40">
      <div className={`w-2 h-2 rounded-full ${config.color} ${config.pulse ? 'animate-pulse' : ''}`} />
      <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">
        {config.label}
      </span>
    </div>
  );
};

export default StatusIndicator;

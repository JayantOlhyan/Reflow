"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  X,
} from "lucide-react";

interface ErrorDiagnosticModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRetry?: () => void;
  title?: string;
  userMessage: string;
  technicalError?: string | null;
  errorCode?: string | null;
  requestId?: string | null;
}

export const ErrorDiagnosticModal: React.FC<ErrorDiagnosticModalProps> = ({
  isOpen,
  onClose,
  onRetry,
  title = "Action Failed",
  userMessage,
  technicalError,
  errorCode = "SYSTEM_ERROR",
  requestId,
}) => {
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-canvas/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="bg-paper-2 border border-error-border rounded-panel max-w-lg w-full p-6 shadow-2xl text-ink relative"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close error dialog"
          className="absolute top-4 right-4 text-muted hover:text-ink p-1.5 rounded-control hover:bg-paper-3 transition-colors duration-150"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5">
          <div className="p-2.5 bg-error-soft border border-error-border rounded-control text-error shrink-0">
            <AlertTriangle className="w-5 h-5" strokeWidth={1.6} />
          </div>
          <div className="space-y-1 pr-6">
            <h3 className="text-base font-medium text-ink">{title}</h3>
            <p className="text-sm text-ink-2 leading-relaxed">{userMessage}</p>
          </div>
        </div>

        {/* Technical Diagnostics Accordion */}
        {technicalError && (
          <div className="mt-5 border-t border-rule pt-4">
            <button
              type="button"
              onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
              className="flex items-center justify-between w-full text-xs font-medium text-muted hover:text-ink py-1 transition-colors duration-150"
            >
              <span>Technical diagnostics ({errorCode})</span>
              {showTechnicalDetails ? (
                <ChevronUp className="w-4 h-4 text-muted" />
              ) : (
                <ChevronDown className="w-4 h-4 text-muted" />
              )}
            </button>

            {showTechnicalDetails && (
              <div className="mt-2 p-3 bg-canvas border border-rule rounded-control text-xs font-mono text-error space-y-1.5 overflow-x-auto">
                {requestId && (
                  <div>
                    <span className="text-muted">Request ID:</span> {requestId}
                  </div>
                )}
                <div>
                  <span className="text-muted">Error code:</span> {errorCode}
                </div>
                <div className="text-ink-2 whitespace-pre-wrap max-h-36 overflow-y-auto">
                  {technicalError}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-6 flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 text-xs font-medium text-ink-2 hover:text-ink rounded-control hover:bg-paper-3 transition-colors duration-150"
          >
            Dismiss
          </button>
          {onRetry && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRetry();
              }}
              className="h-9 inline-flex items-center gap-1.5 px-4 text-xs font-medium text-primary-ink bg-primary-fill hover:bg-primary-fill-hover rounded-control transition-colors duration-150"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry action</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

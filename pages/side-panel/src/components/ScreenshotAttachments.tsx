import { MAX_SCREENSHOTS, SCREENSHOT_INPUT_TYPES } from '@extension/shared';
import { useRef } from 'react';
import type { ScreenshotAttachment } from '../hooks/useScreenshotAttachments';

interface Props {
  screenshots: ScreenshotAttachment[];
  reading: boolean;
  disabled: boolean;
  error: string;
  onAdd: (files: File[]) => Promise<void>;
  onClipboard: () => Promise<void>;
  onRemove: (id: string) => void;
}

export default function ScreenshotAttachments({
  screenshots,
  reading,
  disabled,
  error,
  onAdd,
  onClipboard,
  onRemove,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <section className="issue-attachments" aria-label="Extra screenshots" aria-busy={reading}>
      <div className="issue-attachments-heading">
        <span className="create-issue-field-label">
          Extra screenshots ({screenshots.length}/{MAX_SCREENSHOTS})
        </span>
        <div className="issue-attachments-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={disabled || reading || screenshots.length >= MAX_SCREENSHOTS}
            onClick={() => {
              void onClipboard();
            }}>
            Paste image
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={disabled || reading || screenshots.length >= MAX_SCREENSHOTS}
            onClick={() => input.current?.click()}>
            Add images
          </button>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept={SCREENSHOT_INPUT_TYPES.join(',')}
        multiple
        hidden
        disabled={disabled || reading}
        aria-label="Choose extra screenshots"
        onChange={event => {
          void onAdd(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      <p className="issue-attachments-hint" aria-live="polite">
        {reading
          ? 'Preparing images…'
          : 'Drop screenshots here, add files, or paste an image from your clipboard. HEIC/HEIF images are converted to JPEG for GitHub and Productive. Up to 5 images, 5 MB each, 10 MB total.'}
      </p>
      {screenshots.length > 0 && (
        <ul className="issue-attachments-list">
          {screenshots.map(screenshot => (
            <li key={screenshot.id} className="issue-attachment">
              <img src={screenshot.dataUrl} alt={screenshot.file.name} />
              <span className="issue-attachment-name" title={screenshot.file.name}>
                {screenshot.file.name}
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Remove ${screenshot.file.name}`}
                disabled={disabled || reading}
                onClick={() => onRemove(screenshot.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="issue-attachments-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

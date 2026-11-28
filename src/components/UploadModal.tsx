import { PromptEditor } from './PromptEditor';

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function UploadModal({ isOpen, onClose, onSuccess }: UploadModalProps) {
  return <PromptEditor mode="create" isOpen={isOpen} onClose={onClose} onSuccess={onSuccess} />;
}

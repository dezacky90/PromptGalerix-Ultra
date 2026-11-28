import { Prompt } from '../lib/supabase';
import { PromptEditor } from './PromptEditor';

type EditPromptModalProps = {
  prompt: Prompt | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (id: string, updates: Partial<Prompt>) => Promise<void>;
};

export function EditPromptModal({ prompt, isOpen, onClose, onSave }: EditPromptModalProps) {
  return <PromptEditor mode="edit" isOpen={isOpen} prompt={prompt} onClose={onClose} onSave={onSave} />;
}

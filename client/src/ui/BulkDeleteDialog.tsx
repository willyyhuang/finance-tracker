import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useStore } from '../data/store';
import type { Transaction } from '../lib/types';
import { Modal } from './controls';

export function BulkDeleteDialog({ transactions, onDone, onClose }: {
  transactions: Transaction[]; onDone: (failedIds: string[]) => void; onClose: () => void;
}) {
  const { deleteTransactions } = useStore();
  const [progress, setProgress] = useState<number | null>(null);
  const count = `${transactions.length} ${transactions.length === 1 ? 'entry' : 'entries'}`;

  async function destroy() {
    setProgress(0);
    onDone(await deleteTransactions(transactions.map(t => t.id), setProgress));
  }

  return (
    <Modal title={`Delete ${count}?`} onClose={onClose}>
      <p className="muted">This can't be undone. Export first if you want a copy.</p>
      <div className="row between">
        <button type="button" className="button" disabled={progress !== null} onClick={onClose}>Cancel</button>
        <button type="button" className="button destructive" disabled={progress !== null} onClick={destroy}>
          <Trash2 size={16} /> {progress === null ? `Delete ${count}` : `Deleting ${progress} of ${transactions.length}…`}
        </button>
      </div>
    </Modal>
  );
}

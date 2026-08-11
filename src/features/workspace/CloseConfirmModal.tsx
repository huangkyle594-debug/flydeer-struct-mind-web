import { useNavigate } from 'react-router-dom';
import Modal from '../../components/Modal';
import { useWorkspaceStore } from '../../stores/workspaceStore';

/** 关闭图 / 离开工作区时的保存确认框：保存并继续 / 不保存 / 取消 */
export default function CloseConfirmModal() {
  const pendingClose = useWorkspaceStore((s) => s.pendingClose);
  const graphs = useWorkspaceStore((s) => s.graphs);
  const saving = useWorkspaceStore((s) => s.saving);
  const confirmCloseSave = useWorkspaceStore((s) => s.confirmCloseSave);
  const confirmCloseDiscard = useWorkspaceStore((s) => s.confirmCloseDiscard);
  const cancelClose = useWorkspaceStore((s) => s.cancelClose);

  const navigate = useNavigate();

  if (!pendingClose) return null;
  const { intent, dirtyIds } = pendingClose;
  const names = dirtyIds.map((id) => graphs[id]?.name ?? id);

  async function handleSave() {
    await confirmCloseSave();
    if (intent === 'leave') navigate('/');
  }

  async function handleDiscard() {
    await confirmCloseDiscard();
    if (intent === 'leave') navigate('/');
  }

  return (
    <Modal open title="有未保存的变更" onClose={cancelClose}>
      <p className="text-sm text-fg-mute">
        {intent === 'leave' ? '离开工作区前，' : '要关闭的图中，'}以下 {names.length} 张图有未推送后端的改动：
      </p>
      <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto rounded-md bg-surface-1 px-3 py-2">
        {names.map((name, i) => (
          <li key={dirtyIds[i]} className="flex items-center gap-1.5 font-mono text-xs text-fg">
            <span className="size-1.5 shrink-0 rounded-full bg-accent" />
            <span className="truncate">{name}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-fg-faint">
        「不保存」将丢弃本次未推送的编辑，恢复为上次保存（或加载）时的内容。
      </p>

      <div className="mt-4 flex justify-end gap-2">
        <button
          onClick={cancelClose}
          disabled={saving}
          className="rounded-md px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg disabled:opacity-40"
        >
          取消
        </button>
        <button
          onClick={() => void handleDiscard()}
          disabled={saving}
          className="rounded-md border border-line-strong px-3.5 py-2 text-sm text-fg hover:bg-surface-3 disabled:opacity-40"
        >
          不保存
        </button>
        <button
          onClick={() => void handleSave()}
          disabled={saving}
          className="rounded-md bg-accent-deep px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-40"
        >
          {saving ? '保存中…' : intent === 'leave' ? '保存并离开' : '保存并关闭'}
        </button>
      </div>
    </Modal>
  );
}

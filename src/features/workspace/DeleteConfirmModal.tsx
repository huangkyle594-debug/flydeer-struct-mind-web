import Modal from '../../components/Modal';
import { useWorkspaceStore } from '../../stores/workspaceStore';

/** 目录树删除确认：删除目标图及其全部子孙图 */
export default function DeleteConfirmModal() {
  const pendingDelete = useWorkspaceStore((s) => s.pendingDelete);
  const graphs = useWorkspaceStore((s) => s.graphs);
  const saving = useWorkspaceStore((s) => s.saving);
  const confirmDelete = useWorkspaceStore((s) => s.confirmDelete);
  const cancelDelete = useWorkspaceStore((s) => s.cancelDelete);

  if (!pendingDelete) return null;

  const target = graphs[pendingDelete.graphIds[0]];
  const childCount = pendingDelete.graphIds.length - 1;
  const dirtyCount = pendingDelete.dirtyIds.length;

  return (
    <Modal open title="删除图" onClose={cancelDelete}>
      <p className="text-sm text-fg-mute">
        确定删除
        <span className="mx-1 font-mono font-medium text-fg">「{target?.name ?? '未知'}」</span>
        {childCount > 0 ? (
          <>
            及其 <span className="font-medium text-fg">{childCount}</span> 张子图吗？
          </>
        ) : (
          '吗？'
        )}
        此操作不可撤销。
      </p>
      {dirtyCount > 0 && (
        <p className="mt-2 text-xs text-danger">
          其中有 {dirtyCount} 张图尚未保存到后端，删除后将无法恢复这些未保存编辑。
        </p>
      )}
      {pendingDelete.graphIds.length > 1 && (
        <ul className="mt-3 max-h-32 space-y-1 overflow-y-auto rounded-md bg-surface-1 px-3 py-2">
          {pendingDelete.graphIds.map((id) => (
            <li key={id} className="font-mono text-xs text-fg-mute">
              /{graphs[id]?.name ?? id}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <button
          onClick={cancelDelete}
          disabled={saving}
          className="rounded-md px-3.5 py-2 text-sm text-fg-mute hover:bg-surface-3 hover:text-fg disabled:opacity-40"
        >
          取消
        </button>
        <button
          onClick={() => void confirmDelete()}
          disabled={saving}
          className="rounded-md bg-danger px-3.5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-40"
        >
          {saving ? '删除中…' : '删除'}
        </button>
      </div>
    </Modal>
  );
}

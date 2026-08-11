import { useEffect, useRef } from 'react';
import { useWorkspaceStore } from '../stores/workspaceStore';

/** 焦点在输入控件 / 富文本时不触发画布快捷键 */
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

function hasOpenDialog(): boolean {
  return Boolean(document.querySelector('[role="dialog"]'));
}

/**
 * 画布快捷键（挂在 window 上，工作区级唯一入口）：
 * - Cmd/Ctrl+S 保存、+Shift 全部保存
 * - Cmd/Ctrl+Z 撤销、+Shift / Cmd+Y 重做
 * - Cmd/Ctrl+C/X/V 复制/剪切/粘贴、Cmd+D 副本
 * - Cmd/Ctrl+Alt+C/V 格式刷
 * - Cmd/Ctrl+A 全选、Cmd/Ctrl+G 编组、+Shift 解组
 * - 方向键微移 1px（Shift ×10），按住连续微移合并为一条历史
 * - F2 / Enter 编辑标签、Esc 清空选中
 */
export function useCanvasKeymap() {
  // 方向键按住期间保持一个历史批次，keyup 收口
  const nudgeBatchOpen = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const store = useWorkspaceStore.getState();
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key;
      const lower = key.toLowerCase();

      // 保存对输入态也生效（阻止浏览器默认保存页面）
      if (mod && lower === 's') {
        e.preventDefault();
        if (store.mode !== 'edit' || store.saving) return;
        if (e.shiftKey) void store.saveAllDirty();
        else if (store.activeGraphId && store.dirtyGraphIds[store.activeGraphId]) {
          void store.saveActiveGraph();
        }
        return;
      }

      if (isEditableTarget(e.target) || hasOpenDialog()) return;
      const editable = store.mode === 'edit';

      if (mod && lower === 'z') {
        if (!editable) return;
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        return;
      }
      if (mod && lower === 'y') {
        if (!editable) return;
        e.preventDefault();
        store.redo();
        return;
      }

      if (mod && e.altKey && lower === 'c') {
        if (!editable) return;
        e.preventDefault();
        const id = store.selectedNodeIds[0] ?? store.selectedEdgeIds[0];
        if (id) store.copyCellStyle(id);
        return;
      }
      if (mod && e.altKey && lower === 'v') {
        if (!editable) return;
        e.preventDefault();
        const ids = [...store.selectedNodeIds, ...store.selectedEdgeIds];
        store.pasteCellStyle(ids);
        return;
      }

      if (mod && lower === 'c') {
        if (store.selectedNodeIds.length === 0) return;
        e.preventDefault();
        store.copySelection();
        return;
      }
      if (mod && lower === 'x') {
        if (!editable || store.selectedNodeIds.length === 0) return;
        e.preventDefault();
        store.cutSelection();
        return;
      }
      if (mod && lower === 'v') {
        if (!editable) return;
        e.preventDefault();
        store.pasteClipboard();
        return;
      }
      if (mod && lower === 'd') {
        if (!editable || store.selectedNodeIds.length === 0) return;
        e.preventDefault();
        store.duplicateNodes(store.selectedNodeIds, { select: true });
        return;
      }
      if (mod && lower === 'a') {
        if (!store.activeGraphId) return;
        e.preventDefault();
        store.selectAll();
        return;
      }
      if (mod && lower === 'g') {
        if (!editable) return;
        e.preventDefault();
        if (e.shiftKey) store.ungroupSelection();
        else store.groupSelection();
        return;
      }

      if (
        editable &&
        !mod &&
        (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight')
      ) {
        if (store.selectedNodeIds.length === 0) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
        const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
        if (!nudgeBatchOpen.current) {
          nudgeBatchOpen.current = true;
          store.beginHistoryBatch();
        }
        store.nudgeSelection(dx, dy);
        return;
      }

      if (editable && (key === 'F2' || key === 'Enter')) {
        const ids = store.selectedNodeIds;
        if (ids.length !== 1) return;
        e.preventDefault();
        store.requestLabelEdit(ids[0]);
        return;
      }

      if (key === 'Escape') {
        if (store.selectedNodeIds.length === 0 && store.selectedEdgeIds.length === 0) return;
        store.clearSelection();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        nudgeBatchOpen.current &&
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight')
      ) {
        nudgeBatchOpen.current = false;
        useWorkspaceStore.getState().endHistoryBatch();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (nudgeBatchOpen.current) {
        nudgeBatchOpen.current = false;
        useWorkspaceStore.getState().endHistoryBatch();
      }
    };
  }, []);
}

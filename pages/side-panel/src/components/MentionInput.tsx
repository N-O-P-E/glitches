import { useEffect, useRef, useState, useCallback } from 'react';
import type { JiraCommentSegment } from '@extension/shared';

interface MentionUser {
  accountId: string;
  displayName: string;
  avatarUrl?: string;
}

interface MentionInputProps {
  projectKey: string;
  segments: JiraCommentSegment[];
  onChange: (segments: JiraCommentSegment[]) => void;
  placeholder?: string;
  minRows?: number;
}

const MENTION_TAG = 'SPAN';
const MENTION_ATTR = 'data-mention-id';

/** Walk a contenteditable element and read structured segments out of it. */
const readSegmentsFromDom = (el: HTMLElement): JiraCommentSegment[] => {
  const out: JiraCommentSegment[] = [];
  const pushText = (text: string) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last && last.type === 'text') last.text += text;
    else out.push({ type: 'text', text });
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(node.textContent ?? '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el2 = node as HTMLElement;
    if (el2.tagName === 'BR') {
      pushText('\n');
      return;
    }
    if (el2.tagName === MENTION_TAG && el2.hasAttribute(MENTION_ATTR)) {
      out.push({
        type: 'mention',
        accountId: el2.getAttribute(MENTION_ATTR) ?? '',
        displayName: (el2.getAttribute('data-mention-name') ?? el2.textContent ?? '').replace(/^@/, ''),
      });
      return;
    }
    // Div acts as a new line
    if (el2.tagName === 'DIV' && out.length > 0) {
      pushText('\n');
    }
    el2.childNodes.forEach(walk);
  };
  el.childNodes.forEach(walk);
  return out;
};

export default function MentionInput({
  projectKey,
  segments,
  onChange,
  placeholder = 'Write a comment…',
  minRows = 4,
}: MentionInputProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [users, setUsers] = useState<MentionUser[]>([]);
  const [menu, setMenu] = useState<{ query: string; anchor: { top: number; left: number } } | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  // Fetch assignable users for the project once it changes
  useEffect(() => {
    if (!projectKey) {
      setUsers([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { jiraDomain, jiraEmail, jiraToken } = await chrome.storage.local.get([
          'jiraDomain',
          'jiraEmail',
          'jiraToken',
        ]);
        if (!jiraDomain || !jiraEmail || !jiraToken) return;
        const auth = btoa(`${jiraEmail}:${jiraToken}`);
        const res = await fetch(
          `https://${jiraDomain}/rest/api/3/user/assignable/search?project=${projectKey}&maxResults=100`,
          { headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' } },
        );
        if (!res.ok) return;
        const data = (await res.json()) as Array<{
          accountId: string;
          displayName: string;
          avatarUrls?: Record<string, string>;
        }>;
        if (cancelled) return;
        setUsers(
          data.map(u => ({ accountId: u.accountId, displayName: u.displayName, avatarUrl: u.avatarUrls?.['24x24'] })),
        );
      } catch {
        // ignore — mentions just become unavailable
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectKey]);

  // Render initial DOM from segments (only on mount or when editor empty / externally reset)
  const initializedRef = useRef(false);
  useEffect(() => {
    const el = editorRef.current;
    if (!el || initializedRef.current) return;
    el.innerHTML = '';
    for (const seg of segments) {
      if (seg.type === 'text') {
        const lines = seg.text.split('\n');
        lines.forEach((line, idx) => {
          el.appendChild(document.createTextNode(line));
          if (idx < lines.length - 1) el.appendChild(document.createElement('br'));
        });
      } else {
        const span = document.createElement('span');
        span.contentEditable = 'false';
        span.setAttribute(MENTION_ATTR, seg.accountId);
        span.setAttribute('data-mention-name', seg.displayName);
        span.className = 'mention-chip';
        span.textContent = `@${seg.displayName}`;
        el.appendChild(span);
        el.appendChild(document.createTextNode('\u00A0'));
      }
    }
    initializedRef.current = true;
  }, [segments]);

  // External reset: if parent clears segments, clear the editor too
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (segments.length === 0 && initializedRef.current) {
      el.innerHTML = '';
    }
  }, [segments]);

  const emit = useCallback(() => {
    if (!editorRef.current) return;
    onChange(readSegmentsFromDom(editorRef.current));
  }, [onChange]);

  const closeMenu = () => {
    setMenu(null);
    setActiveIdx(0);
  };

  const detectMentionContext = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return null;
    const range = sel.getRangeAt(0);
    if (!editorRef.current.contains(range.startContainer)) return null;
    if (range.startContainer.nodeType !== Node.TEXT_NODE) return null;
    const text = range.startContainer.textContent ?? '';
    const caret = range.startOffset;
    // Look backwards for last '@' that starts a word
    let i = caret - 1;
    while (i >= 0) {
      const ch = text[i];
      if (ch === '@') break;
      if (ch === ' ' || ch === '\n' || ch === '\t') return null;
      i--;
    }
    if (i < 0) return null;
    if (i > 0) {
      const prev = text[i - 1];
      if (prev && prev !== ' ' && prev !== '\n' && prev !== '\t') return null;
    }
    const query = text.slice(i + 1, caret);
    const rect = range.getBoundingClientRect();
    const editorRect = editorRef.current.getBoundingClientRect();
    return {
      query,
      atOffset: i,
      endOffset: caret,
      node: range.startContainer,
      anchor: { top: rect.bottom - editorRect.top + 4, left: rect.left - editorRect.left },
    };
  };

  const onInput = () => {
    const ctx = detectMentionContext();
    if (ctx) {
      setMenu({ query: ctx.query, anchor: ctx.anchor });
      setActiveIdx(0);
    } else {
      closeMenu();
    }
    emit();
  };

  const insertMention = (user: MentionUser) => {
    const ctx = detectMentionContext();
    if (!ctx) return;
    const { node, atOffset, endOffset } = ctx;
    const textNode = node as Text;
    const before = textNode.textContent?.slice(0, atOffset) ?? '';
    const after = textNode.textContent?.slice(endOffset) ?? '';
    textNode.textContent = before;

    const span = document.createElement('span');
    span.contentEditable = 'false';
    span.setAttribute(MENTION_ATTR, user.accountId);
    span.setAttribute('data-mention-name', user.displayName);
    span.className = 'mention-chip';
    span.textContent = `@${user.displayName}`;

    const trailing = document.createTextNode('\u00A0' + after);
    textNode.parentNode?.insertBefore(trailing, textNode.nextSibling);
    textNode.parentNode?.insertBefore(span, trailing);

    // Place caret after the inserted space
    const range = document.createRange();
    range.setStart(trailing, 1);
    range.collapse(true);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);

    closeMenu();
    emit();
  };

  const filteredUsers = menu
    ? users.filter(u => u.displayName.toLowerCase().includes(menu.query.toLowerCase())).slice(0, 8)
    : [];

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (menu && filteredUsers.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx(i => (i + 1) % filteredUsers.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx(i => (i - 1 + filteredUsers.length) % filteredUsers.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        insertMention(filteredUsers[activeIdx]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu();
        return;
      }
    }
  };

  const isEmpty = segments.length === 0 || (segments.length === 1 && segments[0].type === 'text' && !segments[0].text);

  return (
    <div className="mention-input-wrap" style={{ position: 'relative' }}>
      <div
        ref={editorRef}
        className="mention-input"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        tabIndex={0}
        aria-multiline="true"
        aria-label={placeholder}
        onInput={onInput}
        onKeyDown={onKeyDown}
        onBlur={() => setTimeout(closeMenu, 150)}
        data-placeholder={placeholder}
        style={{ minHeight: `${minRows * 20}px` }}
      />
      {isEmpty && (
        <div className="mention-input-placeholder" aria-hidden>
          {placeholder}
        </div>
      )}
      {menu && filteredUsers.length > 0 && (
        <div className="mention-menu" style={{ position: 'absolute', top: menu.anchor.top, left: menu.anchor.left }}>
          {filteredUsers.map((u, idx) => (
            <button
              type="button"
              key={u.accountId}
              className={`mention-menu-item ${idx === activeIdx ? 'mention-menu-item--active' : ''}`}
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseDown={e => e.preventDefault()}
              onClick={() => insertMention(u)}>
              {u.avatarUrl && <img src={u.avatarUrl} alt="" width={20} height={20} />}
              <span>{u.displayName}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

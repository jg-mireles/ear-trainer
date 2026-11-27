/* --- Session Score Pill & Drill Report Drawer --- */
.header-badges {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}

.session-pill {
  font-size: 0.82rem;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.35);
  color: var(--accent);
}

.session-card {
  padding: 10px 14px;
}

.session-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.danger-outline {
  border-color: rgba(239, 68, 68, 0.45);
  color: #fca5a5;
}

.session-breakdown-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.session-item-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 10px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.22);
  font-size: 0.86rem;
}

.session-item-stat {
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.8rem;
}

.session-item-stat.good {
  background: rgba(34, 197, 94, 0.16);
  color: #86efac;
}

.session-item-stat.mid {
  background: rgba(234, 179, 8, 0.16);
  color: #fde047;
}

.session-item-stat.weak {
  background: rgba(239, 68, 68, 0.16);
  color: #fca5a5;
}

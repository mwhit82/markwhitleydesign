import { useEffect, useState } from "react";
import { formatTime } from "../rally-core/data";
import { presets } from "../rally-core/destinations";
import type { daily } from "./competition";

type Row = { name: string; rank: number; time: number; mine: boolean };

export function EventBoard({
  expanded = false,
  event,
  weekly = false,
}: {
  expanded?: boolean;
  weekly?: boolean;
  event?: ReturnType<typeof daily>;
}) {
  const [board, setBoard] = useState<{
    entries: Row[];
    me: Row | null;
    total: number;
  } | null>();
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      edition: "v2",
      ...(event
        ? { daily: event.date, car: String(event.car) }
        : { championship: weekly ? "weekly" : "1" }),
    });
    for (const [key, value] of Object.entries(
      event?.selection ?? presets.Finland,
    ))
      query.set(key, String(value));
    fetch("/api/rally/leaderboard?" + query, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!controller.signal.aborted) setBoard(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setBoard(null);
      });
    return () => controller.abort();
  }, [event, weekly]);
  if (!board)
    return (
      <p role="status">
        {board === null ? "Standings unavailable" : "Loading times…"}
      </p>
    );
  const rows = board.entries.slice(0, expanded ? 20 : 3);
  if (board.me && board.me.rank > rows.length) rows.push(board.me);
  return rows.length ? (
    <>
      {expanded && (
        <p>
          {board.me
            ? "Personal best · #" +
              board.me.rank +
              " of " +
              board.total +
              " · " +
              formatTime(board.me.time)
            : weekly
              ? "Weekly standings"
              : "All-time standings"}
        </p>
      )}
      <ol>
        {rows.map((row) => (
          <li key={row.rank} data-current={row.mine}>
            <span>
              #{row.rank} {row.name}
            </span>
            <b>{formatTime(row.time)}</b>
          </li>
        ))}
      </ol>
    </>
  ) : (
    <p>
      {event ? "Set today’s first clean time." : "No championship times yet."}
    </p>
  );
}

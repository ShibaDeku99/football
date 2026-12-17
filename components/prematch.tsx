"use client"

import { useState } from "react"
import Link from "next/link"
import { ChartNoAxesCombined, LoaderCircle } from "lucide-react"
import { sides, type Match, type Side } from "@/lib/models"
import {
  average,
  fmt,
  indicators,
  insights,
  selectedGames,
  windows,
  type Indicator,
  type PreMatch,
  type PressingMap,
  type WindowKey,
} from "@/lib/prematch"
import { useData } from "./store"
import { Crest } from "./ui"
import styles from "./prematch.module.css"

export function PreMatchPanel({ match }: { match: Match }) {
  const [range, setRange] = useState<WindowKey>("5")
  const [measureSeason, setMeasureSeason] = useState(false)
  const path = "prematch?id=" + match.id
  const query = useData<PreMatch>(path)
  const seasonPPDA = range === "season" || measureSeason
  const measure = range !== "season" || measureSeason
  const pressure = useData<PressingMap>(
    path + "&press=" + (seasonPPDA ? "season" : range),
    undefined,
    measure && !!query.data,
  )
  const data = query.data
  if (!data)
    return (
      <section className={"panel " + styles.wait} aria-live="polite">
        {query.isError ? (
          <>
            <span>Chưa tải được dữ liệu trước trận.</span>
            <button onClick={() => query.refetch()}>Thử lại</button>
          </>
        ) : (
          <>
            <LoaderCircle size={17} className="animate-spin" />
            Đang đối chiếu lịch sử hai đội…
          </>
        )}
      </section>
    )
  const samples = (s: Side) => selectedGames(data[s].games, s, range)
  const notes = insights(data, range, pressure.data)
  const cell = (side: Side, key: Indicator) => {
    const list = samples(side)
    const stat = average(list, key, pressure.data?.[side])
    const season = average(
      selectedGames(data[side].games, side, "season"),
      key,
      seasonPPDA ? pressure.data?.[side] : undefined,
    )
    return (
      <td className={styles[side]}>
        {stat ? (
          <>
            <strong>{fmt(stat.value)}</strong>{" "}
            <small>
              {stat.n}/{list.length}
            </small>
          </>
        ) : key === "ppda" && pressure.isFetching ? (
          <span role="status">Đang đo…</span>
        ) : (
          <span aria-label="Thiếu dữ liệu">—</span>
        )}
        {range !== "season" && season && (
          <small className={styles.compare}>
            Mùa {fmt(season.value)} · {season.n} trận
          </small>
        )}
      </td>
    )
  }
  return (
    <section className={"panel " + styles.panel} aria-label="Phân tích trước trận">
      <div className={styles.head}>
        <h2>
          <ChartNoAxesCombined size={18} className="accent" /> Phân tích trước trận
        </h2>
        <div role="group" aria-label="Mẫu so sánh">
          {(Object.keys(windows) as WindowKey[]).map((w) => (
            <button key={w} type="button" aria-pressed={range === w} onClick={() => setRange(w)}>
              {windows[w]}
            </button>
          ))}
        </div>
      </div>
      <p className={styles.caption}>
        {match.league.name} ·{" "}
        {range === "venue"
          ? "Chủ nhà đá sân nhà, đội khách đá sân khách trong mùa này."
          : range === "season"
            ? "Tất cả trận đã đá trong mùa này."
            : "Các trận gần nhất tại giải, có thể gồm mùa trước."}{" "}
        Chỉ lấy kết quả trước ngày {match.date.slice(0, 10).split("-").reverse().join("/")} (UTC).
      </p>
      <div className={styles.notes} aria-live="polite">
        {notes.length ? (
          notes.map((n) => <p key={n}>{n}</p>)
        ) : (
          <p>Chưa đủ 3 trận có dữ liệu để nhận định xu hướng.</p>
        )}
      </div>
      <table aria-label="Chỉ số trước trận">
        <thead>
          <tr>
            <th scope="col">
              <Crest item={match.home} size={21} />
              {match.home.name}
            </th>
            <th scope="col">Trung bình/trận</th>
            <th scope="col">
              {match.away.name}
              <Crest item={match.away} size={21} />
            </th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(indicators) as Indicator[]).map((key) => (
            <tr key={key}>
              {cell("home", key)}
              <th scope="row">{indicators[key]}</th>
              {cell("away", key)}
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.caption}>
        {range !== "season" && !measureSeason && (
          <button type="button" onClick={() => setMeasureSeason(true)}>
            Đối chiếu PPDA cả mùa
          </button>
        )}
        {range === "season" && !measure && (
          <button type="button" onClick={() => setMeasureSeason(true)}>
            Tính PPDA cả mùa
          </button>
        )}
        {pressure.isError && (
          <button type="button" onClick={() => pressure.refetch()}>
            Thử lại PPDA
          </button>
        )}
        {seasonPPDA && pressure.isFetching && <p>Đang tổng hợp các hành động phòng ngự cả mùa…</p>}
        <p>
          Phân số là số trận có dữ liệu trên số trận đã chọn. Dấu — nghĩa là chưa có dữ liệu. PPDA lấy tổng
          đường chuyền của đối thủ chia cho số hành động phòng ngự trong ⅔ sân gần khung thành đối thủ. PPDA
          thấp gợi ý pressing thường xuyên hơn.
        </p>
        <p>
          Điểm/trận của đối thủ tính trên tối đa 10 trận tại giải trước từng lần đối đầu, cần ít nhất 5 trận.
          Các chỉ số này bổ sung cho phân tích và chưa thay đổi xác suất thắng.
        </p>
      </div>
      <h3>Nhân sự và lịch thi đấu</h3>
      <div className={styles.squads}>
        {sides.map((s) => {
          const { squad, days } = data[s]
          return (
            <div key={s}>
              <strong>{match[s].name}</strong>
              <p>{days == null ? "Thiếu lịch thi đấu." : `Cách trận gần nhất tại giải ${days} ngày.`}</p>
              {squad ? (
                <>
                  <p>
                    Đội hình {squad.probable ? "dự kiến" : "xác nhận"} {squad.formation}
                    {squad.changes != null ? ` · ${squad.changes} thay đổi so với trận trước tại giải` : ""}
                  </p>
                  {!!squad.missing.length && (
                    <p>
                      <b>Vắng mặt</b> · {squad.missing.join(", ")}
                    </p>
                  )}
                  {!!squad.doubtful.length && (
                    <p>
                      <b>Bỏ ngỏ</b> · {squad.doubtful.join(", ")}
                    </p>
                  )}
                </>
              ) : (
                <p>Chưa có dữ liệu nhân sự trước trận.</p>
              )}
            </div>
          )
        })}
      </div>
      <details>
        <summary>Trận dùng để tính chỉ số</summary>
        {sides.map((s) => (
          <div key={s}>
            <h3>{match[s].name}</h3>
            {samples(s).map((g) => (
              <Link key={g.id} href={"/match/" + g.id} prefetch={false}>
                <span>
                  {g.day} · {g.home ? "Nhà" : "Khách"} · {g.opponent}
                </span>
                <span>
                  {g.source ?? "Thiếu xG"} {g.xg != null ? fmt(g.xg) : "—"} /{" "}
                  {g.xga != null ? fmt(g.xga) : "—"}
                </span>
              </Link>
            ))}
          </div>
        ))}
      </details>
      <p className={styles.caption}>
        ESPN{sides.some((s) => data[s].squad) && " · 365Scores"}
        {sides.some((s) => data[s].games.some((g) => g.source === "xGMind")) && (
          <>
            {" "}
            · xG bổ sung từ{" "}
            <a href="https://github.com/ddzyx/xgmind-football-xg-dataset" target="_blank" rel="noreferrer">
              xGMind
            </a>{" "}
            (CC BY 4.0, trễ 30 ngày)
          </>
        )}
      </p>
    </section>
  )
}

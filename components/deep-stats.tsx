"use client"
import { useId, useMemo, useState } from "react"
import { sides, type Detail, type Member, type Side } from "@/lib/models"
import {
  DEEP_STATS_SECTIONS,
  XT_MAX,
  buildExpectedThreat,
  buildLivePlayerRatings,
  buildPassingNetwork,
  buildPlayerComparison,
  buildShotComparison,
  buildTeamDominance,
  clamp,
  type DeepStatsSection,
  type DominanceZone,
  type EnrichedShot,
  type ExpectedThreatReport,
  type LiveRatingsReport,
  type PassNode,
  type PassingNetwork,
  type PlayerAnalyticsProfile,
  type ShotComparisonReport,
  type TeamDominanceReport,
  type ThreatPass,
} from "@/lib/deep-stats"
import { Crest, Empty, PlayerPhoto } from "./ui"
import styles from "./deep-stats.module.css"

export { DEEP_STATS_SECTIONS, type DeepStatsSection }

const HOME_LINE_COLORS = ["#b5fb58", "#34d399", "#facc15", "#a3e635", "#2dd4bf"]
const AWAY_LINE_COLORS = ["#65b1ff", "#c084fc", "#fb7185", "#38bdf8", "#f472b6"]

function PitchLines({ stroke = "#d0f7d645" }: { stroke?: string }) {
  return (
    <g stroke={stroke} fill="none" strokeWidth="1.5" pointerEvents="none">
      <path d="M1 1H629V407H1Z M315 1V407 M1 83H99V325H1 M629 83H531V325H629 M1 149H33V259H1 M629 149H597V259H629 M99 160Q142 204 99 248 M531 160Q488 204 531 248" />
      <circle cx="315" cy="204" r="55" />
      {[66, 315, 564].map((x) => (
        <circle key={x} cx={x} cy="204" r="2.2" fill={stroke} />
      ))}
    </g>
  )
}

function modeBadge(mode: PassingNetwork["mode"]) {
  if (mode === "recorded") return { text: "Log chuyền trực tiếp", cls: styles.badge }
  if (mode === "tracker") return { text: "Chuỗi phối hợp ghi nhận", cls: styles.badge + " " + styles.badgeBlue }
  if (mode === "estimated") return { text: "Vị trí ước tính", cls: styles.badge + " " + styles.badgeWarn }
  return { text: "Chưa có dữ liệu", cls: styles.badge + " " + styles.badgeWarn }
}

function SingleTeamNetworkCard({
  d,
  net,
  minOverride,
}: {
  d: Detail
  net: PassingNetwork
  minOverride: number | null
}) {
  const [lockedId, setLockedId] = useState<string | null>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const activeId = hoverId ?? lockedId
  const isHome = net.side === "home"
  const accent = isHome ? "#b5fb58" : "#65b1ff"
  const nodeFill = isHome ? "#1a3318" : "#15293d"

  const threshold = minOverride ?? net.defaultMinPasses
  const visibleLinks = net.links.filter((l) => l.count >= threshold)
  const maxLinkCount = Math.max(1, net.links[0]?.count ?? 1)
  const maxTouches = Math.max(1, ...net.nodes.map((n) => Math.max(n.touches, n.passes, 1)))

  const activeNode: PassNode | undefined = net.nodes.find((n) => n.id === activeId)
  const connectedIds = new Set<string>()
  const partnerRows: { id: string; name: string; count: number; sent: number; recv: number }[] = []

  if (activeNode) {
    connectedIds.add(activeNode.id)
    for (const l of net.links) {
      if (l.aId === activeNode.id) {
        connectedIds.add(l.bId)
        partnerRows.push({ id: l.bId, name: l.bShort, count: l.count, sent: l.aToB, recv: l.bToA })
      } else if (l.bId === activeNode.id) {
        connectedIds.add(l.aId)
        partnerRows.push({ id: l.aId, name: l.aShort, count: l.count, sent: l.bToA, recv: l.aToB })
      }
    }
    partnerRows.sort((a, b) => b.count - a.count)
  }

  const badge = modeBadge(net.mode)

  return (
    <div className={styles.networkCard}>
      <div className={styles.networkHeader}>
        <Crest item={d.match[net.side]} size={22} />
        <span className={styles.networkTeam}>{net.teamName}</span>
        {net.formation && <small className="muted">{net.formation}</small>}
        <span className={badge.cls}>{badge.text}</span>
        <span className={styles.networkMeta}>
          {net.totalPasses > 0 ? (
            <>
              <strong className={isHome ? styles.homeText : styles.awayText}>{net.accuracyPct}%</strong>
              <span>({net.completedPasses}/{net.totalPasses})</span>
            </>
          ) : (
            <span>Chưa có thống kê chuyền</span>
          )}
        </span>
      </div>

      {!net.nodes.length ? (
        <Empty>Chưa có đội hình thi đấu cho {net.teamName}.</Empty>
      ) : (
        <>
          <div className={styles.pitchDirection}>
            <span>Sân nhà</span>
            <span className={isHome ? styles.homeText : styles.awayText}>Hướng tấn công {net.teamName} →</span>
          </div>

          <div className={styles.pitchWrap}>
            <svg
              className={styles.pitchSvg}
              viewBox="0 0 630 408"
              role="img"
              aria-label={"Sơ đồ mạng chuyền bóng " + net.teamName}
            >
              <PitchLines />
              {/* Tactical thirds & average team height */}
              <g stroke="#ffffff1e" strokeDasharray="4 4" strokeWidth="1">
                <line x1="210" y1="2" x2="210" y2="406" />
                <line x1="420" y1="2" x2="420" y2="406" />
              </g>
              <line
                x1={net.avgX * 6.3}
                y1="6"
                x2={net.avgX * 6.3}
                y2="402"
                stroke={accent}
                strokeOpacity="0.35"
                strokeDasharray="6 4"
                strokeWidth="1.5"
              />
              <text
                x={clamp(net.avgX * 6.3 + 5, 16, 540)}
                y="18"
                fill={accent}
                fillOpacity="0.82"
                fontSize="10.5"
                fontWeight="700"
              >
                TB {Math.round(net.avgX * 1.05)}m
              </text>

              {/* Weighted pass links */}
              <g>
                {(activeNode ? net.links.filter((l) => l.aId === activeNode.id || l.bId === activeNode.id || l.count >= threshold) : visibleLinks).map((link) => {
                  const x1 = link.ax * 6.3
                  const y1 = link.ay * 4.08
                  const x2 = link.bx * 6.3
                  const y2 = link.by * 4.08
                  const isPartnerLink =
                    !!activeNode && (link.aId === activeNode.id || link.bId === activeNode.id)
                  const width = 1.6 + (link.count / maxLinkCount) * 7.2
                  const opacity = activeNode
                    ? isPartnerLink
                      ? 0.92
                      : 0.09
                    : clamp(0.24 + (link.count / maxLinkCount) * 0.62, 0.24, 0.86)
                  const mx = (x1 + x2) / 2
                  const my = (y1 + y2) / 2

                  return (
                    <g key={link.key}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={isPartnerLink ? "#ffffff" : accent}
                        strokeWidth={isPartnerLink ? Math.max(2.6, width) : width}
                        strokeOpacity={opacity}
                        strokeLinecap="round"
                      >
                        <title>{`${link.aName} ↔ ${link.bName}: ${link.count} đường chuyền (${link.aToB} / ${link.bToA})`}</title>
                      </line>
                      {(isPartnerLink || (link.count >= Math.max(6, maxLinkCount * 0.55) && !activeNode)) && (
                        <g pointerEvents="none">
                          <rect
                            x={mx - 11}
                            y={my - 8}
                            width="22"
                            height="16"
                            rx="5"
                            fill="#091310dd"
                            stroke={accent}
                            strokeOpacity="0.6"
                            strokeWidth="1"
                          />
                          <text
                            x={mx}
                            y={my + 3.5}
                            textAnchor="middle"
                            fill="#f3f5f7"
                            fontSize="9.5"
                            fontWeight="800"
                          >
                            {link.count}
                          </text>
                        </g>
                      )}
                    </g>
                  )
                })}
              </g>

              {/* Player nodes */}
              <g>
                {net.nodes.map((node) => {
                  const cx = node.x * 6.3
                  const cy = node.y * 4.08
                  const volume = Math.max(node.touches, node.passes, 1)
                  const r = 12.5 + Math.sqrt(volume / maxTouches) * 8.5
                  const selected = activeNode?.id === node.id
                  const dimmed = !!activeNode && !connectedIds.has(node.id)
                  const labelW = clamp(node.shortName.length * 6.1 + 12, 38, 96)
                  const labelY = cy + r + 12 > 398 ? cy - r - 15 : cy + r + 4

                  return (
                    <g
                      key={node.id}
                      className={styles.nodeGroup}
                      role="button"
                      tabIndex={0}
                      aria-label={
                        node.name +
                        " · " +
                        node.passes +
                        " chuyền · " +
                        node.touches +
                        " chạm bóng"
                      }
                      opacity={dimmed ? 0.32 : 1}
                      onPointerEnter={() => setHoverId(node.id)}
                      onPointerLeave={() => setHoverId(null)}
                      onClick={() => setLockedId((cur) => (cur === node.id ? null : node.id))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          setLockedId((cur) => (cur === node.id ? null : node.id))
                        }
                      }}
                    >
                      {selected && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r + 5}
                          fill="none"
                          stroke="#ffbe3d"
                          strokeWidth="2.4"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill={selected ? accent : nodeFill}
                        stroke={selected ? "#ffffff" : accent}
                        strokeWidth={selected ? 2.6 : 2.1}
                      />
                      <text
                        x={cx}
                        y={cy + 4}
                        textAnchor="middle"
                        fill={selected ? "#0b110d" : "#f5f7fa"}
                        fontSize="11"
                        fontWeight="800"
                      >
                        {node.number ?? node.position ?? "•"}
                      </text>
                      <rect
                        x={clamp(cx - labelW / 2, 3, 627 - labelW)}
                        y={labelY}
                        width={labelW}
                        height="15"
                        rx="4"
                        fill="#07100de0"
                      />
                      <text
                        x={clamp(cx, 3 + labelW / 2, 627 - labelW / 2)}
                        y={labelY + 11}
                        textAnchor="middle"
                        fill="#eef2f6"
                        fontSize="9.5"
                        fontWeight="700"
                      >
                        {node.shortName}
                      </text>
                    </g>
                  )
                })}
              </g>
            </svg>
          </div>

          {activeNode ? (
            <div className={styles.inspectorBar} aria-live="polite">
              <strong className={isHome ? styles.homeText : styles.awayText}>
                #{activeNode.number ?? "—"} {activeNode.name}
              </strong>
              <span>
                · {activeNode.accuratePasses}/{activeNode.passes} chuyền · {activeNode.touches} chạm
                {activeNode.xtAdded > 0 ? " · +" + activeNode.xtAdded.toFixed(3) + " xT" : ""}
              </span>
              {partnerRows.length > 0 ? (
                partnerRows.slice(0, 5).map((p) => (
                  <span key={p.id} className={styles.partnerTag}>
                    ↔ {p.name} ({p.count})
                  </span>
                ))
              ) : (
                <span className="muted">Chưa có liên kết chuyền đạt ngưỡng</span>
              )}
            </div>
          ) : (
            <div className={styles.metricsMini}>
              <div className={styles.miniBox}>
                <span className={styles.miniLabel}>Trạm trung chuyển</span>
                <span className={styles.miniVal}>
                  {net.hubPlayer ? net.hubPlayer.shortName + " (" + net.hubPlayer.count + ")" : "—"}
                </span>
              </div>
              <div className={styles.miniBox}>
                <span className={styles.miniLabel}>Cặp kết nối mạnh nhất</span>
                <span className={styles.miniVal}>
                  {net.topPair ? net.topPair.label + " (" + net.topPair.count + ")" : "—"}
                </span>
              </div>
              <div className={styles.miniBox}>
                <span className={styles.miniLabel}>Độ cao / Rộng TB</span>
                <span className={styles.miniVal}>
                  {Math.round(net.avgX * 1.05)}m · {Math.round(net.avgWidth * 0.68)}m
                </span>
              </div>
            </div>
          )}

          <p className={styles.honestCaption}>{net.sourceLabel}</p>
        </>
      )}
    </div>
  )
}

function PassingNetworkPanel({
  d,
  homeNet,
  awayNet,
}: {
  d: Detail
  homeNet: PassingNetwork
  awayNet: PassingNetwork
}) {
  const [teamFilter, setTeamFilter] = useState<"both" | Side>("both")
  const [minOverride, setMinOverride] = useState<number | null>(null)
  const thresholds = [1, 2, 4, 6]

  return (
    <section className="panel" aria-label="Sơ đồ mạng lưới chuyền bóng">
      <div className={styles.sectionHead}>
        <div className={styles.titleBlock}>
          <div className={styles.titleRow}>
            <h2>1. Sơ đồ mạng lưới chuyền bóng (Passing Network)</h2>
          </div>
          <span className={styles.subtitle}>
            Vị trí chạm bóng trung bình, khối lượng luân chuyển & liên kết chuyền giữa các cầu thủ (chạm vào cầu thủ để soi đối tác)
          </span>
        </div>

        <div className={styles.toolbar}>
          <div className={styles.chipGroup} role="group" aria-label="Chọn đội xem mạng chuyền">
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={teamFilter === "both"}
              onClick={() => setTeamFilter("both")}
            >
              Song song
            </button>
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={teamFilter === "home"}
              onClick={() => setTeamFilter("home")}
            >
              {d.match.home.name}
            </button>
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={teamFilter === "away"}
              onClick={() => setTeamFilter("away")}
            >
              {d.match.away.name}
            </button>
          </div>

          <div className={styles.chipGroup} role="group" aria-label="Ngưỡng số đường chuyền tối thiểu">
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={minOverride === null}
              onClick={() => setMinOverride(null)}
            >
              Tự động
            </button>
            {thresholds.map((n) => (
              <button
                key={n}
                type="button"
                className={styles.chipBtn}
                aria-pressed={minOverride === n}
                onClick={() => setMinOverride(n)}
              >
                ≥ {n}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.sectionBody}>
        <div className={teamFilter === "both" ? styles.dualGrid : styles.singleGrid}>
          {(teamFilter === "both" || teamFilter === "home") && (
            <SingleTeamNetworkCard d={d} net={homeNet} minOverride={minOverride} />
          )}
          {(teamFilter === "both" || teamFilter === "away") && (
            <SingleTeamNetworkCard d={d} net={awayNet} minOverride={minOverride} />
          )}
        </div>
      </div>
    </section>
  )
}

function xtCellFill(val: number, maxVal = XT_MAX): string {
  const normVal = clamp(Math.pow(val / Math.max(0.001, maxVal), 0.52), 0, 1)
  const r = Math.round(16 + normVal * 195)
  const g = Math.round(35 + normVal * 205)
  const b = Math.round(44 + (1 - normVal) * 24)
  const alpha = (0.24 + normVal * 0.56).toFixed(2)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function ExpectedThreatPanel({ d, xt }: { d: Detail; xt: ExpectedThreatReport }) {
  const markerUid = useId().replaceAll(":", "")
  const [sideFilter, setSideFilter] = useState<"all" | Side>("all")
  const [surfaceMode, setSurfaceMode] = useState<"base" | "received">("base")
  const [activePassKey, setActivePassKey] = useState<string | null>(null)
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number } | null>(null)

  const filteredTopPasses = useMemo(() => {
    const pool = xt.passes.filter(
      (p) => p.completed && p.positiveXt > 0 && (sideFilter === "all" || p.side === sideFilter),
    )
    return pool.sort((a, b) => b.positiveXt - a.positiveXt).slice(0, 12)
  }, [xt.passes, sideFilter])

  const filteredPlayers = useMemo(
    () =>
      xt.topPlayers
        .filter((p) => sideFilter === "all" || p.side === sideFilter)
        .slice(0, 8),
    [xt.topPlayers, sideFilter],
  )

  const homeXt = xt.teams.home.totalXt
  const awayXt = xt.teams.away.totalXt
  const sumXt = homeXt + awayXt || 1
  const homeShare = xt.passes.length ? Math.round((homeXt / sumXt) * 100) : 50

  // Compute received threat heat per cell for current side filter
  const cellReceived = useMemo(() => {
    return Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 12 }, (_, c) => {
        if (sideFilter === "home") return xt.teams.home.zoneThreat[r][c]
        if (sideFilter === "away") return xt.teams.away.zoneThreat[r][c]
        return xt.teams.home.zoneThreat[r][c] + xt.teams.away.zoneThreat[r][c]
      }),
    )
  }, [xt.teams, sideFilter])

  const maxReceived = Math.max(0.02, ...cellReceived.flat())
  const cellW = 628 / 12
  const cellH = 406 / 8

  const findMember = (side: Side, id?: string, name?: string): Member | undefined =>
    d[side].members.find((m) => (id && m.id === id) || (name && m.name === name))

  const activePass: ThreatPass | undefined =
    filteredTopPasses.find((p) => p.key === activePassKey) ?? filteredTopPasses[0]

  return (
    <section className="panel" aria-label="Độ nguy hiểm kỳ vọng xT">
      <div className={styles.sectionHead}>
        <div className={styles.titleBlock}>
          <div className={styles.titleRow}>
            <h2>2. Độ nguy hiểm kỳ vọng (Expected Threat — xT)</h2>
            <span className={styles.badge}>Lưới 12×8</span>
          </div>
          <span className={styles.subtitle}>
            Đo lường xác suất ghi bàn tăng thêm ΔxT = xT(điểm đến) − xT(điểm đi) của từng đường chuyền tịnh tiến
          </span>
        </div>

        <div className={styles.toolbar}>
          <div className={styles.chipGroup} role="group" aria-label="Lọc đội cho bản đồ xT">
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={sideFilter === "all"}
              onClick={() => setSideFilter("all")}
            >
              Cả hai đội
            </button>
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={sideFilter === "home"}
              onClick={() => setSideFilter("home")}
            >
              {d.match.home.name}
            </button>
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={sideFilter === "away"}
              onClick={() => setSideFilter("away")}
            >
              {d.match.away.name}
            </button>
          </div>

          <div className={styles.chipGroup} role="group" aria-label="Chế độ mặt sân xT">
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={surfaceMode === "base"}
              onClick={() => setSurfaceMode("base")}
            >
              Mặt chuẩn 12×8
            </button>
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={surfaceMode === "received"}
              onClick={() => setSurfaceMode("received")}
            >
              Nhiệt vùng nhận +xT
            </button>
          </div>
        </div>
      </div>

      <div className={styles.sectionBody}>
        {/* Team total xT comparison */}
        <div className={styles.xtCompareBox}>
          <div className={styles.xtCompareTop}>
            <div className={styles.xtTeamScore}>
              <Crest item={d.match.home} size={22} />
              <strong>{d.match.home.name}</strong>
              <span className={styles.xtBig + " " + styles.homeText}>+{homeXt.toFixed(2)} xT</span>
              <small className="muted">
                ({xt.teams.home.progressivePasses} tịnh tiến · {xt.teams.home.boxDeliveries} vào vòng cấm)
              </small>
            </div>
            <div className={styles.xtTeamScore}>
              <small className="muted">
                ({xt.teams.away.progressivePasses} tịnh tiến · {xt.teams.away.boxDeliveries} vào vòng cấm)
              </small>
              <span className={styles.xtBig + " " + styles.awayText}>+{awayXt.toFixed(2)} xT</span>
              <strong>{d.match.away.name}</strong>
              <Crest item={d.match.away} size={22} />
            </div>
          </div>
          <div className={styles.splitTrack} aria-label="Tỉ trọng xT tạo ra giữa hai đội">
            <div className={styles.splitFillHome} style={{ width: homeShare + "%" }} />
            <div className={styles.splitFillAway} style={{ width: 100 - homeShare + "%" }} />
          </div>
        </div>

        {/* 12×8 Interactive xT Pitch */}
        <div className={styles.pitchDirection}>
          <span>0.006 xT (Sân nhà)</span>
          <span>Hướng tấn công chuẩn hóa → (Khung thành đối phương: 0.257 xT)</span>
        </div>

        <div className={styles.darkPitchWrap}>
          <svg
            className={styles.pitchSvg}
            viewBox="0 0 630 408"
            role="img"
            aria-label="Mặt sân lưới 12 nhân 8 Expected Threat xT và các đường chuyền nguy hiểm nhất"
          >
            <defs>
              <marker
                id={markerUid + "-home"}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#b5fb58" />
              </marker>
              <marker
                id={markerUid + "-away"}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#65b1ff" />
              </marker>
              <marker
                id={markerUid + "-active"}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 9.5 5 L 0 9 z" fill="#ffbe3d" />
              </marker>
            </defs>

            {/* 12×8 xT Grid Cells */}
            <g>
              {xt.grid.map((rowArr, r) =>
                rowArr.map((baseVal, c) => {
                  const x = 1 + c * cellW
                  const y = 1 + r * cellH
                  const recVal = cellReceived[r][c]
                  const fill =
                    surfaceMode === "base"
                      ? xtCellFill(baseVal, XT_MAX)
                      : recVal > 0
                        ? xtCellFill(recVal, maxReceived)
                        : "rgba(15, 25, 34, 0.35)"
                  const isPicked = selectedCell?.row === r && selectedCell?.col === c
                  const showLabel = c >= 8 || (r === 3 && c % 2 === 1)

                  return (
                    <g
                      key={r + "-" + c}
                      className={styles.nodeGroup}
                      onClick={() =>
                        setSelectedCell((prev) => (prev?.row === r && prev?.col === c ? null : { row: r, col: c }))
                      }
                    >
                      <rect
                        x={x}
                        y={y}
                        width={cellW}
                        height={cellH}
                        fill={fill}
                        stroke={isPicked ? "#ffbe3d" : "#9dc3d41c"}
                        strokeWidth={isPicked ? 2 : 0.8}
                      >
                        <title>{`Ô [${c + 1}, ${r + 1}] · xT gốc: ${baseVal.toFixed(4)} · +xT nhận: ${recVal.toFixed(3)}`}</title>
                      </rect>
                      {showLabel && (
                        <text
                          x={x + cellW / 2}
                          y={y + cellH / 2 + 3}
                          textAnchor="middle"
                          fill="#e6f4f18c"
                          fontSize="8.8"
                          fontWeight="650"
                          pointerEvents="none"
                        >
                          {surfaceMode === "base"
                            ? baseVal >= 0.1
                              ? baseVal.toFixed(2)
                              : "." + baseVal.toFixed(3).slice(2)
                            : recVal > 0
                              ? "+" + recVal.toFixed(2)
                              : ""}
                        </text>
                      )}
                    </g>
                  )
                }),
              )}
            </g>

            <PitchLines stroke="#e2f8ea4f" />

            {/* Progressive +ΔxT Pass Arrows */}
            <g>
              {filteredTopPasses.map((p) => {
                const isSelected = activePass?.key === p.key
                const x1 = p.start.x * 6.3
                const y1 = p.start.y * 4.08
                const x2 = p.end.x * 6.3
                const y2 = p.end.y * 4.08
                const stroke = isSelected ? "#ffbe3d" : p.side === "home" ? "#b5fb58" : "#65b1ff"
                const markerEnd =
                  "url(#" +
                  markerUid +
                  (isSelected ? "-active" : p.side === "home" ? "-home" : "-away") +
                  ")"

                return (
                  <g
                    key={p.key}
                    className={styles.nodeGroup}
                    onPointerEnter={() => setActivePassKey(p.key)}
                    onClick={() => setActivePassKey(p.key)}
                  >
                    <circle
                      cx={x1}
                      cy={y1}
                      r={isSelected ? 4.4 : 3}
                      fill={stroke}
                      fillOpacity={isSelected ? 1 : 0.8}
                    />
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={stroke}
                      strokeWidth={isSelected ? 3.3 : 2.1}
                      strokeOpacity={isSelected ? 1 : 0.78}
                      markerEnd={markerEnd}
                    >
                      <title>{`${p.time} · ${p.player}${p.to ? " → " + p.to : ""} · +${p.positiveXt.toFixed(3)} xT`}</title>
                    </line>
                  </g>
                )
              })}
            </g>
          </svg>
        </div>

        {(selectedCell || activePass) && (
          <div className={styles.inspectorBar} aria-live="polite">
            {selectedCell ? (
              <>
                <strong className={styles.warnText}>
                  Ô lưới [{selectedCell.col + 1}/12, {selectedCell.row + 1}/8]
                </strong>
                <span>
                  · Giá trị xT chuẩn:{" "}
                  <strong>{xt.grid[selectedCell.row][selectedCell.col].toFixed(4)}</strong> (
                  {(xt.grid[selectedCell.row][selectedCell.col] * 100).toFixed(1)}% xác suất ghi bàn) · Tổng +xT đưa bóng vào ô này:{" "}
                  <strong>+{cellReceived[selectedCell.row][selectedCell.col].toFixed(3)}</strong>
                </span>
              </>
            ) : activePass ? (
              <>
                <strong className={activePass.side === "home" ? styles.homeText : styles.awayText}>
                  {activePass.time} · {activePass.player}
                  {activePass.to ? " → " + activePass.to : ""}
                </strong>
                <span>
                  · {activePass.kind === "cross" ? "Tạt bóng" : "Chuyền tịnh tiến"} từ ô [
                  {activePass.startCol + 1},{activePass.startRow + 1}] ({activePass.startXt.toFixed(3)}) tới ô [
                  {activePass.endCol + 1},{activePass.endRow + 1}] ({activePass.endXt.toFixed(3)})
                </span>
                <span className={activePass.side === "home" ? styles.xtPill : styles.xtPill + " " + styles.xtPillAway}>
                  +{activePass.positiveXt.toFixed(3)} xT
                </span>
              </>
            ) : null}
          </div>
        )}

        {/* Ranked tables: Top cầu thủ tạo xT & Đường chuyền nguy hiểm nhất (+xT) */}
        {!xt.passes.length ? (
          <Empty>Chưa có vector tọa độ đầu–cuối của đường chuyền cho trận đấu này.</Empty>
        ) : (
          <div className={styles.dualGrid}>
            <div className={styles.tableCard}>
              <div className={styles.tableCardHead}>
                <span>Top cầu thủ tạo xT</span>
                <small className="muted">Tổng +ΔxT tích lũy</small>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Cầu thủ</th>
                      <th className={styles.numCol}>Chuyền</th>
                      <th className={styles.numCol}>Tịnh tiến</th>
                      <th className={styles.numCol}>+xT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPlayers.map((p, i) => {
                      const member = findMember(p.side, p.id, p.name)
                      return (
                        <tr key={p.id}>
                          <td className="muted">{i + 1}</td>
                          <td>
                            <span className={styles.playerCell}>
                              <PlayerPhoto
                                item={member ?? { id: p.id, name: p.name }}
                                size={26}
                                club={d.match[p.side].name}
                              />
                              <Crest item={d.match[p.side]} size={15} />
                              <span>{p.shortName}</span>
                            </span>
                          </td>
                          <td className={styles.numCol}>
                            {p.completedPasses}/{p.passes}
                          </td>
                          <td className={styles.numCol}>{p.progressivePasses}</td>
                          <td className={styles.numCol}>
                            <span
                              className={
                                p.side === "home"
                                  ? styles.xtPill
                                  : styles.xtPill + " " + styles.xtPillAway
                              }
                            >
                              +{p.xtCreated.toFixed(3)}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className={styles.tableCard}>
              <div className={styles.tableCardHead}>
                <span>Đường chuyền nguy hiểm nhất (+xT)</span>
                <small className="muted">Chạm để soi trên sân</small>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th>Phút</th>
                      <th>Tình huống chuyền</th>
                      <th>Loại</th>
                      <th className={styles.numCol}>+ΔxT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTopPasses.slice(0, 8).map((p) => {
                      const selected = activePass?.key === p.key
                      return (
                        <tr
                          key={p.key}
                          className={
                            styles.clickableRow + (selected ? " " + styles.activeRow : "")
                          }
                          onPointerEnter={() => setActivePassKey(p.key)}
                          onClick={() => setActivePassKey(p.key)}
                        >
                          <td className="muted">{p.time}</td>
                          <td>
                            <span className={styles.playerCell}>
                              <Crest item={d.match[p.side]} size={15} />
                              <span>
                                {p.player}
                                {p.to ? " → " + p.to : ""}
                              </span>
                            </span>
                          </td>
                          <td className="muted">{p.kind === "cross" ? "Tạt bóng" : "Chuyền"}</td>
                          <td className={styles.numCol}>
                            <span
                              className={
                                p.side === "home"
                                  ? styles.xtPill
                                  : styles.xtPill + " " + styles.xtPillAway
                              }
                            >
                              +{p.positiveXt.toFixed(3)}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        <p className={styles.honestCaption}>{xt.sourceLabel}</p>
      </div>
    </section>
  )
}

function PlayerComparisonPanel({
  d,
  xt,
}: {
  d: Detail
  xt: ExpectedThreatReport
}) {
  const initial = useMemo(() => buildPlayerComparison(d, undefined, undefined, xt), [d, xt])
  const [idA, setIdA] = useState<string | undefined>(() => initial.playerA?.id)
  const [idB, setIdB] = useState<string | undefined>(() => initial.playerB?.id)

  const report = useMemo(() => buildPlayerComparison(d, idA, idB, xt), [d, idA, idB, xt])
  const { players, playerA, playerB, axes, rawRows } = report

  const findMember = (p: PlayerAnalyticsProfile): Member | undefined =>
    d[p.side].members.find((m) => m.id === p.id)

  // Radar SVG geometry (center 230, 175, radius 108)
  const cx = 230
  const cy = 175
  const radius = 108
  const rings = [25, 50, 75, 100]

  const pointAt = (idx: number, val: number) => {
    const angle = -Math.PI / 2 + (idx * Math.PI * 2) / 6
    const r = (clamp(val, 0, 100) / 100) * radius
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r] as const
  }

  const polygonPoints = (key: "a" | "b") =>
    axes
      .map((ax, i) => {
        const [x, y] = pointAt(i, ax[key])
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(" ")

  return (
    <section className="panel" aria-label="So sánh cầu thủ bằng biểu đồ radar">
      <div className={styles.sectionHead}>
        <div className={styles.titleBlock}>
          <div className={styles.titleRow}>
            <h2>3. So sánh cầu thủ (Biểu đồ Radar 6 trục)</h2>
          </div>
          <span className={styles.subtitle}>
            Chuẩn hóa 0–100 trên 6 nhóm năng lực thi đấu thực tế kèm bảng đối chiếu thông số gốc
          </span>
        </div>
      </div>

      <div className={styles.sectionBody}>
        {!playerA || !playerB ? (
          <Empty>Chưa đủ dữ liệu thống kê cầu thủ để so sánh trong trận đấu này.</Empty>
        ) : (
          <>
            {/* Dual Player Picker */}
            <div className={styles.pickerGrid}>
              {(
                [
                  { p: playerA, setter: setIdA, label: "Chọn cầu thủ thứ nhất", slot: "A" as const },
                  { p: playerB, setter: setIdB, label: "Chọn cầu thủ thứ hai", slot: "B" as const },
                ] as const
              ).map(({ p, setter, label, slot }) => {
                const member = findMember(p)
                const isSlotA = slot === "A"
                return (
                  <div
                    key={slot}
                    className={
                      styles.pickerCard +
                      " " +
                      (isSlotA ? styles.pickerCardHome : styles.pickerCardAway)
                    }
                  >
                    <div className={styles.pickerTop}>
                      <PlayerPhoto
                        item={member ?? { id: p.id, name: p.name }}
                        size={46}
                        club={p.teamName}
                      />
                      <div className={styles.pickerInfo}>
                        <div className={styles.pickerName}>{p.name}</div>
                        <div className={styles.pickerMeta}>
                          <Crest item={d.match[p.side]} size={16} />
                          <span>{p.teamName}</span>
                          {p.number && <span>· #{p.number}</span>}
                          {p.position && <span>· {p.position}</span>}
                        </div>
                      </div>
                      <span
                        className={
                          styles.ratingBadge + (isSlotA ? "" : " " + styles.ratingBadgeAway)
                        }
                        title={p.ratingPublished ? "Điểm chấm công bố" : "Điểm ước tính từ chỉ số"}
                      >
                        {p.effectiveRating.toFixed(1)}
                        {!p.ratingPublished ? "*" : ""}
                      </span>
                    </div>

                    <select
                      aria-label={label}
                      className={styles.pickerSelect}
                      value={p.id}
                      onChange={(e) => setter(e.target.value)}
                    >
                      {sides.map((s) => (
                        <optgroup key={s} label={d.match[s].name}>
                          {players
                            .filter((cand) => cand.side === s)
                            .map((cand) => (
                              <option key={cand.id} value={cand.id}>
                                {cand.number ? `#${cand.number} ` : ""}
                                {cand.name} ({cand.position ?? "—"} · {cand.effectiveRating.toFixed(1)})
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                )
              })}
            </div>

            {/* 6-axis SVG Radar + Exact Raw Stats Table */}
            <div className={styles.radarLayout}>
              <div className={styles.radarBox}>
                <svg
                  className={styles.radarSvg}
                  viewBox="0 0 460 350"
                  role="img"
                  aria-label={"Biểu đồ radar 6 trục so sánh " + playerA.name + " và " + playerB.name}
                >
                  {/* Concentric hexagonal rings */}
                  {rings.map((pct) => {
                    const ringPts = Array.from({ length: 6 }, (_, i) => {
                      const [x, y] = pointAt(i, pct)
                      return `${x.toFixed(1)},${y.toFixed(1)}`
                    }).join(" ")
                    return (
                      <polygon
                        key={pct}
                        points={ringPts}
                        fill={pct === 100 ? "#141a2260" : "none"}
                        stroke="#2d3644"
                        strokeWidth={pct === 100 ? 1.4 : 1}
                        strokeDasharray={pct === 50 ? "3 3" : undefined}
                      />
                    )
                  })}

                  {/* Radial spokes */}
                  {axes.map((ax, i) => {
                    const [x, y] = pointAt(i, 100)
                    return (
                      <line
                        key={ax.key}
                        x1={cx}
                        y1={cy}
                        x2={x}
                        y2={y}
                        stroke="#2d3644"
                        strokeWidth="1"
                      />
                    )
                  })}

                  {/* Player B Polygon (Blue) */}
                  <polygon
                    points={polygonPoints("b")}
                    fill="#65b1ff"
                    fillOpacity="0.22"
                    stroke="#65b1ff"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                  />

                  {/* Player A Polygon (Lime) */}
                  <polygon
                    points={polygonPoints("a")}
                    fill="#b5fb58"
                    fillOpacity="0.24"
                    stroke="#b5fb58"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />

                  {/* Vertices & Labels */}
                  {axes.map((ax, i) => {
                    const [axX, axY] = pointAt(i, ax.a)
                    const [bxX, bxY] = pointAt(i, ax.b)
                    const [lx, ly] = pointAt(i, 126)
                    const anchor =
                      Math.abs(lx - cx) < 16 ? "middle" : lx > cx ? "start" : "end"

                    return (
                      <g key={ax.key}>
                        <circle cx={bxX} cy={bxY} r="4" fill="#65b1ff" stroke="#0d1117" strokeWidth="1.3">
                          <title>{`${playerB.name} · ${ax.label}: ${ax.b}/100`}</title>
                        </circle>
                        <circle cx={axX} cy={axY} r="4.2" fill="#b5fb58" stroke="#0d1117" strokeWidth="1.3">
                          <title>{`${playerA.name} · ${ax.label}: ${ax.a}/100`}</title>
                        </circle>
                        <text
                          x={lx}
                          y={ly - 3}
                          textAnchor={anchor}
                          fill="#e5eaf1"
                          fontSize="11"
                          fontWeight="700"
                        >
                          {ax.label}
                        </text>
                        <text
                          x={lx}
                          y={ly + 11}
                          textAnchor={anchor}
                          fontSize="10.5"
                          fontWeight="800"
                        >
                          <tspan fill="#b5fb58">{ax.a}</tspan>
                          <tspan fill="#6c7686"> · </tspan>
                          <tspan fill="#65b1ff">{ax.b}</tspan>
                        </text>
                      </g>
                    )
                  })}
                </svg>

                <p className={styles.honestCaption}>
                  <span className={styles.homeText}>■ {playerA.shortName}</span> vs{" "}
                  <span className={styles.awayText}>■ {playerB.shortName}</span> · Thang điểm chuẩn hóa 0–100
                </p>
              </div>

              <div className={styles.compList}>
                {rawRows.map((row) => {
                  const total = row.aValue + row.bValue || 1
                  const aPct = row.aValue === 0 && row.bValue === 0 ? 0 : Math.round((row.aValue / total) * 100)
                  const bPct = row.aValue === 0 && row.bValue === 0 ? 0 : Math.round((row.bValue / total) * 100)
                  return (
                    <div key={row.label} className={styles.compRow}>
                      <div className={styles.compValues}>
                        <span
                          className={
                            styles.compValLeft +
                            (row.aValue >= row.bValue && row.aValue > 0 ? " " + styles.homeText : "")
                          }
                        >
                          {row.aText}
                        </span>
                        <span className={styles.compLabel}>{row.label}</span>
                        <span
                          className={
                            styles.compValRight +
                            (row.bValue >= row.aValue && row.bValue > 0 ? " " + styles.awayText : "")
                          }
                        >
                          {row.bText}
                        </span>
                      </div>
                      <div className={styles.compBars}>
                        <div className={styles.barHalfLeft}>
                          <div className={styles.barFillA} style={{ width: aPct + "%" }} />
                        </div>
                        <div className={styles.barHalfRight}>
                          <div className={styles.barFillB} style={{ width: bPct + "%" }} />
                        </div>
                      </div>
                    </div>
                  )
                })}
                {(!playerA.ratingPublished || !playerB.ratingPublished) && (
                  <p className={styles.honestCaption}>
                    *Điểm ước tính từ bàn thắng, xG, +xT, tỉ lệ chuyền & đóng góp phòng ngự (nguồn chưa công bố điểm chấm)
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

function LiveRatingsPanel({
  d,
  ratings,
}: {
  d: Detail
  ratings: LiveRatingsReport
}) {
  const [preset, setPreset] = useState<"top5" | "home" | "away" | "custom">("top5")
  const [customIds, setCustomIds] = useState<string[]>(() => ratings.top5Ids)
  const [inspectMinute, setInspectMinute] = useState<number | null>(null)

  const activeIds =
    preset === "top5"
      ? ratings.top5Ids
      : preset === "home"
        ? ratings.homeIds
        : preset === "away"
          ? ratings.awayIds
          : customIds

  const togglePlayer = (id: string) => {
    const base = activeIds
    const exists = base.includes(id)
    const next = exists
      ? base.length > 1
        ? base.filter((x) => x !== id)
        : base
      : [...base.slice(-7), id]
    setCustomIds(next)
    setPreset("custom")
  }

  // Assign distinct color to each series
  const colorById = useMemo(() => {
    const map = new Map<string, string>()
    let hIdx = 0,
      aIdx = 0
    for (const s of ratings.series) {
      if (s.side === "home") {
        map.set(s.id, HOME_LINE_COLORS[hIdx % HOME_LINE_COLORS.length])
        hIdx++
      } else {
        map.set(s.id, AWAY_LINE_COLORS[aIdx % AWAY_LINE_COLORS.length])
        aIdx++
      }
    }
    return map
  }, [ratings.series])

  const visibleSeries = ratings.series.filter((s) => activeIds.includes(s.id))
  const endMin = Math.max(1, ratings.endMinute)
  const currentMinute = inspectMinute ?? endMin

  // SVG layout
  const padL = 40
  const padR = 22
  const padT = 18
  const padB = 28
  const plotW = 680 - padL - padR
  const plotH = 250 - padT - padB

  const xOf = (min: number) => padL + (clamp(min, 0, endMin) / endMin) * plotW
  const yOf = (val: number) => padT + ((10 - clamp(val, 3, 10)) / 7) * plotH

  const valueAtMinute = (s: (typeof visibleSeries)[number], m: number) => {
    if (m < s.onMinute || m > s.offMinute) return undefined
    return s.points.find((pt) => pt.minute === m)?.value ?? s.points.at(-1)?.value
  }

  const activeMomentsAtMinute = visibleSeries.flatMap((s) =>
    s.moments
      .filter((m) => Math.abs(m.minute - currentMinute) <= 1)
      .map((m) => ({ player: s.shortName, side: s.side, ...m })),
  )

  return (
    <section className="panel" aria-label="Biến động điểm cầu thủ theo thời gian">
      <div className={styles.sectionHead}>
        <div className={styles.titleBlock}>
          <div className={styles.titleRow}>
            <h2>4. Biến động điểm cầu thủ theo thời gian (Live Player Ratings)</h2>
          </div>
          <span className={styles.subtitle}>
            Theo dõi đường cong phong độ từ mốc khởi điểm 6.5 qua từng bàn thắng, kiến tạo, xG, +xT, cứu thua & thẻ phạt
          </span>
        </div>

        <div className={styles.toolbar}>
          <div className={styles.chipGroup} role="group" aria-label="Bộ lọc nhóm cầu thủ">
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={preset === "top5"}
              onClick={() => setPreset("top5")}
            >
              Top 5
            </button>
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={preset === "home"}
              onClick={() => setPreset("home")}
            >
              {d.match.home.name}
            </button>
            <button
              type="button"
              className={styles.chipBtn}
              aria-pressed={preset === "away"}
              onClick={() => setPreset("away")}
            >
              {d.match.away.name}
            </button>
          </div>
        </div>
      </div>

      <div className={styles.sectionBody}>
        {!ratings.series.length ? (
          <Empty>Biểu đồ biến động điểm theo thời gian sẽ hiển thị khi trận đấu bắt đầu.</Empty>
        ) : (
          <>
            {/* Individual player toggle chips */}
            <div className={styles.playerChipsWrap} role="group" aria-label="Chọn cầu thủ hiển thị trên biểu đồ">
              {ratings.series.slice(0, 14).map((s) => {
                const active = activeIds.includes(s.id)
                const color = colorById.get(s.id) ?? "#b5fb58"
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={styles.playerChip}
                    aria-pressed={active}
                    onClick={() => togglePlayer(s.id)}
                  >
                    <span
                      className={styles.swatch}
                      style={{ background: active ? color : "#454d5c" }}
                    />
                    <span>{s.shortName}</span>
                    <strong style={{ color: active ? color : undefined }}>
                      {s.finalRating.toFixed(1)}
                    </strong>
                  </button>
                )
              })}
            </div>

            <div className={styles.timeChartWrap}>
              <svg
                className={styles.pitchSvg}
                viewBox="0 0 680 250"
                role="img"
                aria-label={"Biểu đồ biến động điểm cầu thủ từ phút 0 tới phút " + endMin}
                onPointerMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect()
                  const svgX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 680
                  const min = clamp(Math.round(((svgX - padL) / plotW) * endMin), 0, endMin)
                  setInspectMinute(min)
                }}
                onPointerLeave={() => setInspectMinute(null)}
              >
                {/* Horizontal rating grid lines */}
                {[4, 6.5, 8, 10].map((val) => {
                  const y = yOf(val)
                  const isBase = val === 6.5
                  return (
                    <g key={val}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={680 - padR}
                        y2={y}
                        stroke={isBase ? "#8c98aa66" : "#28303d"}
                        strokeDasharray={isBase ? "5 4" : undefined}
                        strokeWidth={isBase ? 1.3 : 1}
                      />
                      <text
                        x={padL - 7}
                        y={y + 3.5}
                        textAnchor="end"
                        fill={isBase ? "#cdd5e0" : "#7c8798"}
                        fontSize="10"
                        fontWeight={isBase ? "700" : "500"}
                      >
                        {val.toFixed(1)}
                      </text>
                    </g>
                  )
                })}

                {/* Halftime marker */}
                {endMin > 45 && (
                  <g>
                    <line
                      x1={xOf(45)}
                      y1={padT}
                      x2={xOf(45)}
                      y2={250 - padB}
                      stroke="#394252"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={xOf(45)}
                      y={250 - 8}
                      textAnchor="middle"
                      fill="#7f8a9a"
                      fontSize="10"
                    >
                      45′ (HT)
                    </text>
                  </g>
                )}

                <text x={padL} y={250 - 8} textAnchor="start" fill="#7f8a9a" fontSize="10">
                  0′
                </text>
                <text x={680 - padR} y={250 - 8} textAnchor="end" fill="#7f8a9a" fontSize="10">
                  {endMin}′
                </text>

                {/* Player polylines & key moment markers */}
                {visibleSeries.map((s, idx) => {
                  const color = colorById.get(s.id) ?? "#b5fb58"
                  const pts = s.points
                    .map((pt) => `${xOf(pt.minute).toFixed(1)},${yOf(pt.value).toFixed(1)}`)
                    .join(" ")
                  const dash = idx >= 5 ? "5 3" : undefined

                  return (
                    <g key={s.id}>
                      <polyline
                        points={pts}
                        fill="none"
                        stroke={color}
                        strokeWidth="2.3"
                        strokeDasharray={dash}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      {s.moments
                        .filter((m) => m.kind === "goal" || m.kind === "assist" || m.kind === "card" || m.kind === "save")
                        .map((m, mi) => {
                          const val = valueAtMinute(s, m.minute) ?? s.finalRating
                          return (
                            <circle
                              key={mi}
                              cx={xOf(m.minute)}
                              cy={yOf(val)}
                              r={m.kind === "goal" ? 4.8 : 3.6}
                              fill={m.kind === "card" ? "#ff626e" : color}
                              stroke="#0b0f14"
                              strokeWidth="1.4"
                            >
                              <title>{`${s.name} · ${m.label} → ${val.toFixed(2)}`}</title>
                            </circle>
                          )
                        })}
                    </g>
                  )
                })}

                {/* Hover / Inspect Crosshair */}
                <line
                  x1={xOf(currentMinute)}
                  y1={padT}
                  x2={xOf(currentMinute)}
                  y2={250 - padB}
                  stroke="#ffffff55"
                  strokeWidth="1.2"
                />
              </svg>

              <div className={styles.scrubberRow}>
                <span>Phút {currentMinute}′</span>
                <input
                  type="range"
                  min={0}
                  max={endMin}
                  value={currentMinute}
                  aria-label="Xem điểm cầu thủ tại phút"
                  className={styles.scrubberInput}
                  onChange={(e) => setInspectMinute(Number(e.target.value))}
                />
                <span>{endMin}′</span>
              </div>

              <div className={styles.inspectorBar} aria-live="polite">
                <strong>Phút {currentMinute}′:</strong>
                {visibleSeries.map((s) => {
                  const val = valueAtMinute(s, currentMinute)
                  const color = colorById.get(s.id) ?? "#b5fb58"
                  return (
                    <span key={s.id} className={styles.partnerTag}>
                      <span className={styles.swatch} style={{ background: color }} />
                      {s.shortName}:{" "}
                      <strong style={{ color }}>{val != null ? val.toFixed(2) : "Ngoài sân"}</strong>
                    </span>
                  )
                })}
                {activeMomentsAtMinute.slice(0, 3).map((ev, i) => (
                  <span key={i} className={styles.badge}>
                    {ev.player}: {ev.label}
                  </span>
                ))}
              </div>
            </div>

            <p className={styles.honestCaption}>{ratings.sourceLabel}</p>
          </>
        )}
      </div>
    </section>
  )
}

function zoneFill(z: DominanceZone): string {
  if (z.control === "empty") return "rgba(18, 28, 34, 0.36)"
  if (z.control === "home") {
    const strength = clamp((z.homeShare - 0.5) * 2, 0.16, 1)
    return `rgba(181, 251, 88, ${(0.18 + strength * 0.42).toFixed(2)})`
  }
  if (z.control === "away") {
    const strength = clamp((0.5 - z.homeShare) * 2, 0.16, 1)
    return `rgba(101, 177, 255, ${(0.18 + strength * 0.42).toFixed(2)})`
  }
  return "rgba(245, 196, 81, 0.22)"
}

function TeamDominancePanel({ d, dom }: { d: Detail; dom: TeamDominanceReport }) {
  const [activeZone, setActiveZone] = useState<DominanceZone | null>(null)
  const cellW = 628 / 6
  const cellH = 406 / 4
  const activeCount = dom.homeZones + dom.contestedZones + dom.awayZones || 1

  return (
    <section className="panel" aria-label="Bản đồ khu vực kiểm soát của hai đội">
      <div className={styles.sectionHead}>
        <div className={styles.titleBlock}>
          <div className={styles.titleRow}>
            <h2>5. Bản đồ khu vực kiểm soát (Team Dominance Map)</h2>
            <span className={styles.badge}>24 vùng (6×4)</span>
          </div>
          <span className={styles.subtitle}>
            Phân bổ quyền làm chủ không gian trên 24 khu vực chiến thuật ({d.match.home.name} tấn công sang phải →, ← {d.match.away.name} tấn công sang trái)
          </span>
        </div>
      </div>

      <div className={styles.sectionBody}>
        {dom.totalEvents === 0 ? (
          <Empty>Chưa có dữ liệu tọa độ không gian để lập bản đồ kiểm soát khu vực.</Empty>
        ) : (
          <>
            {/* Zone count summary bar */}
            <div className={styles.xtCompareBox}>
              <div className={styles.xtCompareTop}>
                <div className={styles.xtTeamScore}>
                  <Crest item={d.match.home} size={20} />
                  <strong className={styles.homeText}>
                    {d.match.home.name}: {dom.homeZones} vùng ưu thế
                  </strong>
                </div>
                <span className={styles.warnText}>
                  <strong>Tranh chấp: {dom.contestedZones} vùng</strong>
                </span>
                <div className={styles.xtTeamScore}>
                  <strong className={styles.awayText}>
                    {d.match.away.name}: {dom.awayZones} vùng ưu thế
                  </strong>
                  <Crest item={d.match.away} size={20} />
                </div>
              </div>
              <div className={styles.splitTrack}>
                <div
                  className={styles.splitFillHome}
                  style={{ width: (dom.homeZones / activeCount) * 100 + "%" }}
                />
                <div
                  className={styles.splitFillContested}
                  style={{ width: (dom.contestedZones / activeCount) * 100 + "%" }}
                />
                <div
                  className={styles.splitFillAway}
                  style={{ width: (dom.awayZones / activeCount) * 100 + "%" }}
                />
              </div>
            </div>

            <div className={styles.pitchDirection}>
              <span className={styles.homeText}>{d.match.home.name} tấn công →</span>
              <span className={styles.awayText}>← {d.match.away.name} tấn công</span>
            </div>

            {/* 6×4 Pitch Territorial Grid */}
            <div className={styles.darkPitchWrap}>
              <svg
                className={styles.pitchSvg}
                viewBox="0 0 630 408"
                role="img"
                aria-label="Bản đồ 24 khu vực kiểm soát sân đấu 6 nhân 4"
              >
                <g>
                  {dom.grid.map((rowArr) =>
                    rowArr.map((z) => {
                      const x = 1 + z.col * cellW
                      const y = 1 + z.row * cellH
                      const picked = activeZone?.key === z.key
                      const homePct = Math.round(z.homeShare * 100)
                      const domPct = z.control === "away" ? 100 - homePct : homePct
                      const titleTag =
                        z.control === "home"
                          ? (d.match.home.abbr ?? d.match.home.name.slice(0, 3).toUpperCase()) +
                            " " +
                            domPct +
                            "%"
                          : z.control === "away"
                            ? (d.match.away.abbr ?? d.match.away.name.slice(0, 3).toUpperCase()) +
                              " " +
                              domPct +
                              "%"
                            : z.control === "contested"
                              ? "50/50"
                              : "—"

                      return (
                        <g
                          key={z.key}
                          className={styles.nodeGroup}
                          onPointerEnter={() => setActiveZone(z)}
                          onClick={() =>
                            setActiveZone((cur) => (cur?.key === z.key ? null : z))
                          }
                        >
                          <rect
                            x={x}
                            y={y}
                            width={cellW}
                            height={cellH}
                            fill={zoneFill(z)}
                            stroke={picked ? "#ffffff" : "#d0f7d626"}
                            strokeWidth={picked ? 2.2 : 1}
                          >
                            <title>{`${z.label} · ${d.match.home.name}: ${z.homeCount} (${homePct}%) · ${d.match.away.name}: ${z.awayCount} (${100 - homePct}%)`}</title>
                          </rect>
                          <text
                            x={x + cellW / 2}
                            y={y + cellH / 2 - 2}
                            textAnchor="middle"
                            fill={
                              z.control === "home"
                                ? "#e8ffcb"
                                : z.control === "away"
                                  ? "#d9ecff"
                                  : "#fff2c6"
                            }
                            fontSize="12"
                            fontWeight="800"
                            pointerEvents="none"
                          >
                            {titleTag}
                          </text>
                          {z.total > 0 && (
                            <text
                              x={x + cellW / 2}
                              y={y + cellH / 2 + 14}
                              textAnchor="middle"
                              fill="#d3dde6b8"
                              fontSize="10"
                              fontWeight="600"
                              pointerEvents="none"
                            >
                              {z.homeCount}–{z.awayCount}
                            </text>
                          )}
                        </g>
                      )
                    }),
                  )}
                </g>

                <PitchLines stroke="#ffffff4a" />
              </svg>
            </div>

            {activeZone && (
              <div className={styles.inspectorBar} aria-live="polite">
                <strong>{activeZone.label}:</strong>
                <span className={styles.homeText}>
                  {d.match.home.name} {activeZone.homeCount} pha ({Math.round(activeZone.homeShare * 100)}%)
                  {activeZone.topHomePlayer ? " · Nổi bật: " + activeZone.topHomePlayer : ""}
                </span>
                <span>·</span>
                <span className={styles.awayText}>
                  {d.match.away.name} {activeZone.awayCount} pha (
                  {100 - Math.round(activeZone.homeShare * 100)}%)
                  {activeZone.topAwayPlayer ? " · Nổi bật: " + activeZone.topAwayPlayer : ""}
                </span>
              </div>
            )}

            {/* 3-thirds territorial breakdown */}
            <div className={styles.thirdsGrid}>
              {dom.thirds.map((th) => (
                <div key={th.key} className={styles.thirdCard}>
                  <div className={styles.thirdHead}>
                    <span className={styles.thirdTitle}>{th.label}</span>
                    <small className="muted">{th.subtitle}</small>
                  </div>
                  <div className={styles.xtCompareTop}>
                    <strong className={styles.homeText}>
                      {th.homePct}% ({th.homeCount})
                    </strong>
                    <strong className={styles.awayText}>
                      ({th.awayCount}) {th.awayPct}%
                    </strong>
                  </div>
                  <div className={styles.splitTrack}>
                    <div className={styles.splitFillHome} style={{ width: th.homePct + "%" }} />
                    <div className={styles.splitFillAway} style={{ width: th.awayPct + "%" }} />
                  </div>
                </div>
              ))}
            </div>

            <p className={styles.honestCaption}>{dom.sourceLabel}</p>
          </>
        )}
      </div>
    </section>
  )
}

function ShotComparisonPanel({ d, shots }: { d: Detail; shots: ShotComparisonReport }) {
  const [selectedShot, setSelectedShot] = useState<EnrichedShot | null>(null)

  const maxTimelineXg = Math.max(
    0.8,
    shots.timeline.home.at(-1)?.xg ?? 0,
    shots.timeline.away.at(-1)?.xg ?? 0,
  )
  const endMin = shots.endMinute

  // Cumulative xG SVG coords
  const padL = 40
  const padR = 46
  const padT = 18
  const padB = 26
  const plotW = 640 - padL - padR
  const plotH = 210 - padT - padB
  const xOf = (m: number) => padL + (clamp(m, 0, endMin) / endMin) * plotW
  const yOf = (v: number) => padT + (1 - clamp(v / maxTimelineXg, 0, 1)) * plotH

  const linePts = (side: Side) =>
    shots.timeline[side].map((pt) => `${xOf(pt.minute).toFixed(1)},${yOf(pt.xg).toFixed(1)}`).join(" ")

  return (
    <section className="panel" aria-label="So sánh chất lượng và vị trí dứt điểm">
      <div className={styles.sectionHead}>
        <div className={styles.titleBlock}>
          <div className={styles.titleRow}>
            <h2>6. So sánh chất lượng & vị trí dứt điểm (Shot Comparison)</h2>
          </div>
          <span className={styles.subtitle}>
            Đối chiếu phân vùng dứt điểm (Khu 5m50 · Trong vòng cấm · Ngoài vòng cấm), đường đua xG tích lũy & hiệu suất chuyển hóa
          </span>
        </div>
      </div>

      <div className={styles.sectionBody}>
        {/* Mirrored Pitch Shot Map & Zone Comparison */}
        {shots.shots.length > 0 ? (
          <>
            <div className={styles.pitchDirection}>
              <span className={styles.awayText}>← Khung thành {d.match.away.name} dứt điểm</span>
              <span className={styles.homeText}>Khung thành {d.match.home.name} dứt điểm →</span>
            </div>

            <div className={styles.pitchWrap}>
              <svg
                className={styles.pitchSvg}
                viewBox="0 0 630 408"
                role="img"
                aria-label="Bản đồ đối xứng vị trí và chất lượng dứt điểm hai đội"
              >
                {/* Shaded Penalty Box & 6-Yard Box Zones on both ends */}
                <rect x="1" y="83" width="98" height="242" fill="#65b1ff14" />
                <rect x="1" y="149" width="32" height="110" fill="#65b1ff26" />
                <rect x="531" y="83" width="98" height="242" fill="#b5fb5814" />
                <rect x="597" y="149" width="32" height="110" fill="#b5fb5826" />

                <PitchLines />

                {/* Average shot distance lines */}
                {shots.avgDistance.away > 0 && (
                  <g pointerEvents="none">
                    <line
                      x1={(shots.avgDistance.away / 105) * 630}
                      y1="50"
                      x2={(shots.avgDistance.away / 105) * 630}
                      y2="358"
                      stroke="#65b1ff"
                      strokeOpacity="0.45"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={(shots.avgDistance.away / 105) * 630 + 4}
                      y="64"
                      fill="#65b1ff"
                      fontSize="10"
                      fontWeight="700"
                    >
                      TB {shots.avgDistance.away}m
                    </text>
                  </g>
                )}
                {shots.avgDistance.home > 0 && (
                  <g pointerEvents="none">
                    <line
                      x1={630 - (shots.avgDistance.home / 105) * 630}
                      y1="50"
                      x2={630 - (shots.avgDistance.home / 105) * 630}
                      y2="358"
                      stroke="#b5fb58"
                      strokeOpacity="0.45"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={630 - (shots.avgDistance.home / 105) * 630 - 4}
                      y="64"
                      textAnchor="end"
                      fill="#b5fb58"
                      fontSize="10"
                      fontWeight="700"
                    >
                      TB {shots.avgDistance.home}m
                    </text>
                  </g>
                )}

                {/* Shot Markers */}
                {shots.shots.map((s) => {
                  const cx = s.pitchX * 6.3
                  const cy = s.pitchY * 4.08
                  const r = 4.5 + Math.sqrt(s.effectiveXg) * 14.5
                  const isHome = s.side === "home"
                  const picked = selectedShot?.key === s.key

                  return (
                    <g
                      key={s.key}
                      className={styles.nodeGroup}
                      role="button"
                      tabIndex={0}
                      aria-label={
                        s.minute + "′ " + s.player + " · " + s.zoneLabel + " · " + s.effectiveXg.toFixed(2) + " xG"
                      }
                      onPointerEnter={() => setSelectedShot(s)}
                      onClick={() => setSelectedShot((cur) => (cur?.key === s.key ? null : s))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          setSelectedShot((cur) => (cur?.key === s.key ? null : s))
                        }
                      }}
                    >
                      {s.goal && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r + 3.5}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth="2"
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill={isHome ? "#b5fb58" : "#65b1ff"}
                        fillOpacity={s.goal ? 0.98 : s.onTarget ? 0.76 : 0.42}
                        stroke={picked ? "#ffbe3d" : s.goal ? "#ffffff" : "#0b1412"}
                        strokeWidth={picked ? 2.8 : s.goal ? 2.2 : 1.2}
                      >
                        <title>{`${s.minute}′ · ${s.player} (${s.zoneLabel}, ${s.distanceMeters}m) · ${s.effectiveXg.toFixed(2)} xG`}</title>
                      </circle>
                    </g>
                  )
                })}
              </svg>
            </div>

            {selectedShot && (
              <div className={styles.inspectorBar} aria-live="polite">
                <strong className={selectedShot.side === "home" ? styles.homeText : styles.awayText}>
                  {selectedShot.minute}′ · {selectedShot.player}
                </strong>
                <span>
                  · {selectedShot.zoneLabel} ({selectedShot.distanceMeters}m) · {selectedShot.result}
                </span>
                <span
                  className={
                    selectedShot.side === "home"
                      ? styles.xtPill
                      : styles.xtPill + " " + styles.xtPillAway
                  }
                >
                  {selectedShot.effectiveXg.toFixed(2)} xG
                  {selectedShot.xgEstimated ? "*" : ""}
                </span>
                {selectedShot.goal && <span className={styles.badge}>⚽ BÀN THẮNG</span>}
              </div>
            )}

            {/* 3-Zone Breakdown: Khu 5m50, Trong vòng cấm, Ngoài vòng cấm */}
            <div className={styles.zoneCardsGrid}>
              {shots.zones.home.map((hz, idx) => {
                const az = shots.zones.away[idx]
                const sumShots = hz.shots + az.shots || 1
                return (
                  <div key={hz.key} className={styles.zoneStatCard}>
                    <div className={styles.thirdHead}>
                      <span className={styles.thirdTitle}>{hz.label}</span>
                      <small className="muted">
                        {hz.sharePct}% vs {az.sharePct}%
                      </small>
                    </div>
                    <div className={styles.zoneStatRow}>
                      <strong className={styles.homeText}>
                        {hz.shots} sút ({hz.goals} bàn · {hz.xg.toFixed(2)} xG)
                      </strong>
                      <strong className={styles.awayText}>
                        {az.shots} sút ({az.goals} bàn · {az.xg.toFixed(2)} xG)
                      </strong>
                    </div>
                    <div className={styles.splitTrack}>
                      <div
                        className={styles.splitFillHome}
                        style={{
                          width: (hz.shots === 0 && az.shots === 0 ? 50 : (hz.shots / sumShots) * 100) + "%",
                        }}
                      />
                      <div
                        className={styles.splitFillAway}
                        style={{
                          width: (hz.shots === 0 && az.shots === 0 ? 50 : (az.shots / sumShots) * 100) + "%",
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Cumulative xG Timeline Race Chart (0′–90′) */}
            <div className={styles.timeChartWrap}>
              <div className={styles.thirdHead}>
                <span className={styles.thirdTitle}>Đường đua xG tích lũy (0′–{endMin}′)</span>
                <small className="muted">Mỗi bậc tăng thể hiện chất lượng cú sút · Chấm trắng là bàn thắng</small>
              </div>
              <svg
                className={styles.pitchSvg}
                viewBox="0 0 640 210"
                role="img"
                aria-label="Biểu đồ đường đua bàn thắng kỳ vọng xG tích lũy từ phút 0 tới hết trận"
              >
                {[0, 0.5, 1].map((frac) => {
                  const val = maxTimelineXg * frac
                  const y = yOf(val)
                  return (
                    <g key={frac}>
                      <line x1={padL} y1={y} x2={640 - padR} y2={y} stroke="#262e3a" />
                      <text x={padL - 7} y={y + 3.5} textAnchor="end" fill="#7c8798" fontSize="10">
                        {val.toFixed(1)}
                      </text>
                    </g>
                  )
                })}

                <line
                  x1={xOf(45)}
                  y1={padT}
                  x2={xOf(45)}
                  y2={210 - padB}
                  stroke="#364050"
                  strokeDasharray="3 3"
                />
                <text x={padL} y={210 - 6} fill="#7c8798" fontSize="10">
                  0′
                </text>
                <text x={xOf(45)} y={210 - 6} textAnchor="middle" fill="#7c8798" fontSize="10">
                  45′
                </text>
                <text x={640 - padR} y={210 - 6} textAnchor="end" fill="#7c8798" fontSize="10">
                  {endMin}′
                </text>

                {/* Step race polylines */}
                <polyline
                  points={linePts("away")}
                  fill="none"
                  stroke="#65b1ff"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <polyline
                  points={linePts("home")}
                  fill="none"
                  stroke="#b5fb58"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                />

                {/* Goal dots & end labels */}
                {sides.map((side) => {
                  const color = side === "home" ? "#b5fb58" : "#65b1ff"
                  const last = shots.timeline[side].at(-1)!
                  return (
                    <g key={side}>
                      {shots.timeline[side]
                        .filter((pt) => pt.goal)
                        .map((pt, i) => (
                          <circle
                            key={i}
                            cx={xOf(pt.minute)}
                            cy={yOf(pt.xg)}
                            r="5"
                            fill={color}
                            stroke="#ffffff"
                            strokeWidth="2"
                          >
                            <title>{`⚽ ${pt.minute}′ · ${pt.player} (${pt.shotXg?.toFixed(2)} xG)`}</title>
                          </circle>
                        ))}
                      <text
                        x={640 - padR + 6}
                        y={yOf(last.xg) + 4}
                        fill={color}
                        fontSize="10.5"
                        fontWeight="800"
                      >
                        {last.xg.toFixed(2)}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          </>
        ) : (
          <Empty>Chưa có dữ liệu tọa độ cú sút để vẽ bản đồ vị trí dứt điểm & đường đua xG.</Empty>
        )}

        {/* Head-to-head quality metrics */}
        <div className={styles.compList}>
          <div className={styles.xtCompareTop}>
            <strong className={styles.homeText}>{d.match.home.name}</strong>
            <span className="muted text-xs">Chỉ số chất lượng dứt điểm đối đầu</span>
            <strong className={styles.awayText}>{d.match.away.name}</strong>
          </div>
          {shots.metrics.map((m) => {
            const sum = m.homeValue + m.awayValue || 1
            const hPct = m.homeValue === 0 && m.awayValue === 0 ? 0 : Math.round((m.homeValue / sum) * 100)
            const aPct = m.homeValue === 0 && m.awayValue === 0 ? 0 : Math.round((m.awayValue / sum) * 100)
            return (
              <div key={m.label} className={styles.compRow}>
                <div className={styles.compValues}>
                  <span
                    className={
                      styles.compValLeft +
                      (m.homeValue >= m.awayValue && m.homeValue > 0 ? " " + styles.homeText : "")
                    }
                  >
                    {m.homeText}
                  </span>
                  <span className={styles.compLabel}>{m.label}</span>
                  <span
                    className={
                      styles.compValRight +
                      (m.awayValue >= m.homeValue && m.awayValue > 0 ? " " + styles.awayText : "")
                    }
                  >
                    {m.awayText}
                  </span>
                </div>
                <div className={styles.compBars}>
                  <div className={styles.barHalfLeft}>
                    <div className={styles.barFillA} style={{ width: hPct + "%" }} />
                  </div>
                  <div className={styles.barHalfRight}>
                    <div className={styles.barFillB} style={{ width: aPct + "%" }} />
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <p className={styles.honestCaption}>{shots.sourceLabel}</p>
      </div>
    </section>
  )
}

export function DeepStatsHub({ d }: { d: Detail }) {
  const [section, setSection] = useState<DeepStatsSection>("Tất cả")

  const homeNet = useMemo(() => buildPassingNetwork(d, "home"), [d])
  const awayNet = useMemo(() => buildPassingNetwork(d, "away"), [d])
  const xt = useMemo(() => buildExpectedThreat(d), [d])
  const ratings = useMemo(() => buildLivePlayerRatings(d, xt), [d, xt])
  const dominance = useMemo(() => buildTeamDominance(d), [d])
  const shotComp = useMemo(() => buildShotComparison(d), [d])

  const bestPair =
    (homeNet.topPair?.count ?? 0) >= (awayNet.topPair?.count ?? 0)
      ? homeNet.topPair
        ? { label: homeNet.topPair.label, sub: d.match.home.name + " · " + homeNet.topPair.count + " chuyền" }
        : undefined
      : awayNet.topPair
        ? { label: awayNet.topPair.label, sub: d.match.away.name + " · " + awayNet.topPair.count + " chuyền" }
        : undefined

  const mvp = ratings.series[0]

  const showPassingAndXt = section === "Tất cả" || section === "Mạng chuyền & xT"
  const showRadar = section === "Tất cả" || section === "So sánh cầu thủ"
  const showLiveRatings = section === "Tất cả" || section === "Điểm theo thời gian"
  const showDominanceAndShots = section === "Tất cả" || section === "Kiểm soát & Dứt điểm"

  return (
    <div className={styles.hub}>
      {/* Section Filter Pills */}
      <div className={styles.filterBar} role="group" aria-label="Chuyên mục thống kê chuyên sâu">
        <span className={styles.filterTitle}>Phân tích sâu</span>
        {DEEP_STATS_SECTIONS.map((item) => (
          <button
            key={item}
            type="button"
            className="pill"
            aria-pressed={section === item}
            onClick={() => setSection(item)}
          >
            {item}
          </button>
        ))}
      </div>

      {/* Top 4 Tactical KPI Overview */}
      <div className={styles.kpiStrip}>
        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Độ nguy hiểm kỳ vọng (xT)</span>
          <span className={styles.kpiValue}>
            <span className={styles.homeText}>+{xt.teams.home.totalXt.toFixed(2)}</span>
            {" vs "}
            <span className={styles.awayText}>+{xt.teams.away.totalXt.toFixed(2)}</span>
          </span>
          <span className={styles.kpiSub}>
            {xt.topPlayers[0]
              ? "Dẫn đầu: " + xt.topPlayers[0].shortName + " (+" + xt.topPlayers[0].xtCreated.toFixed(2) + ")"
              : "Lưới 12×8 tiêu chuẩn"}
          </span>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Mạch chuyền chủ lực</span>
          <span className={styles.kpiValue}>{bestPair?.label ?? "—"}</span>
          <span className={styles.kpiSub}>{bestPair?.sub ?? "Mạng kết nối cầu thủ"}</span>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Điểm phong độ cao nhất</span>
          <span className={styles.kpiValue}>
            {mvp ? mvp.shortName + " · " + mvp.finalRating.toFixed(1) : "—"}
          </span>
          <span className={styles.kpiSub}>
            {mvp ? mvp.teamName + " (Đỉnh: " + mvp.peakRating.toFixed(1) + ")" : "Theo thời gian thực"}
          </span>
        </div>

        <div className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Kiểm soát không gian (24 ô)</span>
          <span className={styles.kpiValue}>
            <span className={styles.homeText}>{dominance.homeZones}</span>
            {" - "}
            <span className={styles.warnText}>{dominance.contestedZones}</span>
            {" - "}
            <span className={styles.awayText}>{dominance.awayZones}</span>
          </span>
          <span className={styles.kpiSub}>Ưu thế nhà · Tranh chấp · Ưu thế khách</span>
        </div>
      </div>

      {showPassingAndXt && (
        <>
          <PassingNetworkPanel d={d} homeNet={homeNet} awayNet={awayNet} />
          <ExpectedThreatPanel d={d} xt={xt} />
        </>
      )}

      {showRadar && <PlayerComparisonPanel d={d} xt={xt} />}

      {showLiveRatings && <LiveRatingsPanel d={d} ratings={ratings} />}

      {showDominanceAndShots && (
        <>
          <TeamDominancePanel d={d} dom={dominance} />
          <ShotComparisonPanel d={d} shots={shotComp} />
        </>
      )}
    </div>
  )
}

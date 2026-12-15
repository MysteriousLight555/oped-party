import type { PosterData, PosterRankRow } from './types'

export type PosterTheme = 'light' | 'dark'

export interface PosterOptions {
  theme: PosterTheme
  topCount: 5 | 10 | 15
  showHot: boolean
  showDivergence: boolean
  showTags: boolean
  showPersons: boolean
  showAi: boolean
}

export const DEFAULT_POSTER_OPTIONS: PosterOptions = {
  theme: 'light',
  topCount: 10,
  showHot: true,
  showDivergence: true,
  showTags: true,
  showPersons: true,
  showAi: true
}

const FONT = '"Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", "Segoe UI", sans-serif'
const WIDTH = 860
const PAD = 32
const INNER = WIDTH - PAD * 2
const DPR = 2

interface Palette {
  bg: string
  card: string
  cardBorder: string
  subCard: string
  ink: string
  subInk: string
  muted: string
  divider: string
  heroStart: string
  heroMid: string
  heroEnd: string
  heroText: string
  heroSub: string
  heroPillBg: string
  accent: string
  accentSoft: string
  scoreGod: string
  scoreHot: string
  scoreGood: string
  scoreBase: string
  posBg: string
  posText: string
  negBg: string
  negText: string
  hotBg: string
  hotText: string
  chipBg: string
  chipText: string
  kindBg: string
  kindText: string
  aiBar: string
  aiBg: string
  fav: string
}

const PALETTES: Record<PosterTheme, Palette> = {
  light: {
    bg: '#f2f4f9',
    card: '#ffffff',
    cardBorder: '#e5e8f0',
    subCard: '#f7f9fc',
    ink: '#18191c',
    subInk: '#4b5563',
    muted: '#8c93a0',
    divider: '#edf0f5',
    heroStart: '#fb7299',
    heroMid: '#f25d8e',
    heroEnd: '#23ade5',
    heroText: '#ffffff',
    heroSub: 'rgba(255,255,255,0.9)',
    heroPillBg: 'rgba(255,255,255,0.2)',
    accent: '#fb7299',
    accentSoft: '#fff0f5',
    scoreGod: '#d93870',
    scoreHot: '#ea580c',
    scoreGood: '#0284c7',
    scoreBase: '#374151',
    posBg: '#ecfdf3',
    posText: '#15803d',
    negBg: '#fef2f2',
    negText: '#dc2626',
    hotBg: '#fff7ed',
    hotText: '#ea580c',
    chipBg: '#f1f4f9',
    chipText: '#374151',
    kindBg: '#e0f2fe',
    kindText: '#0369a1',
    aiBar: '#fb7299',
    aiBg: '#fff8fb',
    fav: '#f59e0b'
  },
  dark: {
    bg: '#0f1219',
    card: '#171b26',
    cardBorder: '#282f42',
    subCard: '#1e2433',
    ink: '#f3f5fa',
    subInk: '#c0c7d6',
    muted: '#7f889c',
    divider: '#252c3d',
    heroStart: '#461a36',
    heroMid: '#24244a',
    heroEnd: '#12334d',
    heroText: '#ffffff',
    heroSub: 'rgba(243,245,250,0.85)',
    heroPillBg: 'rgba(255,255,255,0.12)',
    accent: '#ff7aa8',
    accentSoft: 'rgba(255,122,168,0.14)',
    scoreGod: '#ff7aa8',
    scoreHot: '#fbbf24',
    scoreGood: '#38bdf8',
    scoreBase: '#d1d5db',
    posBg: 'rgba(34,197,94,0.16)',
    posText: '#4ade80',
    negBg: 'rgba(248,113,113,0.16)',
    negText: '#f87171',
    hotBg: 'rgba(251,146,60,0.16)',
    hotText: '#fb923c',
    chipBg: '#232a3b',
    chipText: '#d6dce8',
    kindBg: 'rgba(56,189,248,0.16)',
    kindText: '#7dd3fc',
    aiBar: '#ff7aa8',
    aiBg: '#201a2a',
    fav: '#fbbf24'
  }
}

function setFont(ctx: CanvasRenderingContext2D, size: number, weight: number | string = 400) {
  ctx.font = `${weight} ${size}px ${FONT}`
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke?: string
) {
  roundRectPath(ctx, x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = 1
    ctx.stroke()
  }
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const s = String(text || '')
  if (!s || ctx.measureText(s).width <= maxWidth) return s
  const ellipsis = '…'
  let lo = 0
  let hi = s.length
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (ctx.measureText(s.slice(0, mid) + ellipsis).width <= maxWidth) lo = mid
    else hi = mid - 1
  }
  return s.slice(0, lo) + ellipsis
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4
): string[] {
  const raw = String(text || '').replace(/\r/g, '').trim()
  if (!raw) return []
  const lines: string[] = []
  for (const para of raw.split('\n')) {
    const clean = para.trim()
    if (!clean) continue
    let cur = ''
    for (const ch of clean) {
      const next = cur + ch
      if (ctx.measureText(next).width > maxWidth && cur) {
        lines.push(cur)
        cur = ch
        if (lines.length >= maxLines) break
      } else {
        cur = next
      }
    }
    if (lines.length >= maxLines) {
      lines[maxLines - 1] = fitText(ctx, lines[maxLines - 1] + (cur ? '…' : ''), maxWidth)
      return lines
    }
    if (cur) lines.push(cur)
  }
  return lines.slice(0, maxLines)
}

function fmtDiv(v: number | null): string {
  if (v == null) return ''
  const n = Math.round(v * 10) / 10
  return `Δ${n >= 0 ? '+' : ''}${n.toFixed(1)}`
}

function scoreColor(v: number | null, p: Palette): string {
  if (v == null) return p.muted
  if (v >= 9) return p.scoreGod
  if (v >= 8) return p.scoreHot
  if (v >= 7) return p.scoreGood
  return p.scoreBase
}

/** 从 Markdown 格式 AI 锐评里提取最适合海报展示的一段精华文案 */
export function extractAiHighlight(text: string): string {
  const clean = String(text || '')
    .replace(/\r/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .trim()
  if (!clean) return ''
  const stripMd = (s: string) =>
    s
      .replace(/^#+\s*/gm, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^[-*•]\s+/gm, '')
      .trim()

  const summaryMatch = clean.match(
    /(?:^|\n)#*\s*(?:一句话总评|本场总评|总结|结语)[^\n]*\n+([\s\S]{10,420}?)(?=\n#|\n\n#|$)/
  )
  if (summaryMatch?.[1]) {
    const picked = stripMd(summaryMatch[1]).replace(/\n+/g, ' ')
    if (picked.length >= 12) return picked.slice(0, 220)
  }
  const paragraphs = clean
    .split(/\n{2,}/)
    .map(p => stripMd(p).replace(/\n+/g, ' '))
    .filter(p => p.length >= 16)
  if (paragraphs.length) return paragraphs[0].slice(0, 220)
  return stripMd(clean).replace(/\n+/g, ' ').slice(0, 220)
}

interface Pill {
  text: string
  bg: string
  color: string
  bold?: boolean
}

function drawPillFlow(
  ctx: CanvasRenderingContext2D,
  pills: Pill[],
  x: number,
  y: number,
  maxWidth: number,
  dryRun: boolean,
  opts: { fontSize?: number; padX?: number; h?: number; gapX?: number; gapY?: number; maxRows?: number } = {}
): number {
  const fontSize = opts.fontSize ?? 12
  const padX = opts.padX ?? 9
  const h = opts.h ?? 24
  const gapX = opts.gapX ?? 6
  const gapY = opts.gapY ?? 6
  const maxRows = opts.maxRows ?? 3
  let cx = x
  let cy = y
  let rows = 1
  for (const pill of pills) {
    setFont(ctx, fontSize, pill.bold ? 600 : 500)
    const w = Math.min(maxWidth, Math.ceil(ctx.measureText(pill.text).width) + padX * 2)
    if (cx > x && cx + w > x + maxWidth) {
      if (rows >= maxRows) break
      rows += 1
      cx = x
      cy += h + gapY
    }
    if (!dryRun) {
      fillRoundRect(ctx, cx, cy, w, h, h / 2, pill.bg)
      ctx.fillStyle = pill.color
      ctx.textBaseline = 'middle'
      ctx.fillText(fitText(ctx, pill.text, w - padX * 2), cx + padX, cy + h / 2 + 0.5)
    }
    cx += w + gapX
  }
  return pills.length ? cy - y + h : 0
}

function renderPass(
  ctx: CanvasRenderingContext2D,
  data: PosterData,
  opts: PosterOptions,
  dryRun: boolean
): number {
  const p = PALETTES[opts.theme]
  const members = data.summary.members || []
  let y = 0

  // ---------- 1. Hero 头部 ----------
  setFont(ctx, 30, 700)
  const titleLines = wrapText(ctx, data.session.name || 'OP/ED 鉴赏会', INNER - 48, 2)
  const subText = data.session.videoTitle && data.session.videoTitle !== data.session.name
    ? data.session.videoTitle
    : data.session.bvid
      ? `B站合集 ${data.session.bvid}`
      : '新番 OP/ED 鉴赏会战报'
  const dateText = data.session.createdAt ? data.session.createdAt.slice(0, 10) : ''
  const heroH = 66 + titleLines.length * 40 + 28 + 44 + 28

  if (!dryRun) {
    const grad = ctx.createLinearGradient(0, 0, WIDTH, heroH)
    grad.addColorStop(0, p.heroStart)
    grad.addColorStop(0.5, p.heroMid)
    grad.addColorStop(1, p.heroEnd)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, WIDTH, heroH)

    // 装饰光斑
    ctx.save()
    ctx.globalAlpha = opts.theme === 'dark' ? 0.16 : 0.14
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(WIDTH - 70, 36, 110, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(60, heroH - 12, 76, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // 顶部角标
    setFont(ctx, 13, 600)
    const badge = `🎵 OP/ED 鉴赏会战报${dateText ? `  ·  ${dateText}` : ''}`
    const bw = Math.ceil(ctx.measureText(badge).width) + 22
    fillRoundRect(ctx, PAD, 26, bw, 28, 14, p.heroPillBg)
    ctx.fillStyle = p.heroText
    ctx.textBaseline = 'middle'
    ctx.fillText(badge, PAD + 11, 40.5)

    // 主标题
    setFont(ctx, 30, 700)
    ctx.fillStyle = p.heroText
    ctx.textBaseline = 'top'
    titleLines.forEach((line, i) => {
      ctx.fillText(line, PAD, 68 + i * 40)
    })

    // 副标题
    setFont(ctx, 14, 400)
    ctx.fillStyle = p.heroSub
    ctx.fillText(fitText(ctx, subText, INNER), PAD, 68 + titleLines.length * 40 + 4)

    // 摘要统计胶囊
    const statPills: Pill[] = [
      { text: `👥 ${data.summary.memberCount} 人参与`, bg: p.heroPillBg, color: p.heroText, bold: true },
      { text: `🎶 已评 ${data.summary.votedCount}/${data.summary.totalActive} 首`, bg: p.heroPillBg, color: p.heroText, bold: true },
      { text: `✓ 评齐 ${data.summary.completeCount} 首`, bg: p.heroPillBg, color: p.heroText },
      {
        text: `${data.summary.scoreMin}~${data.summary.scoreMax} 分制`,
        bg: p.heroPillBg,
        color: p.heroText
      }
    ]
    drawPillFlow(ctx, statPills, PAD, 68 + titleLines.length * 40 + 34, INNER, false, {
      fontSize: 13,
      padX: 12,
      h: 28,
      gapX: 8,
      maxRows: 1
    })
  }

  y = heroH + 22

  // 通用卡片容器助手
  const drawCardSection = (title: string, subtitle: string, renderBody: (bx: number, by: number, bw: number) => number) => {
    const cardPadX = 24
    const cardPadTop = 20
    const headerH = subtitle ? 48 : 30
    const bx = PAD + cardPadX
    const bw = INNER - cardPadX * 2
    const bodyH = renderBody(bx, y + cardPadTop + headerH, bw)
    const totalH = cardPadTop + headerH + bodyH + 20
    if (!dryRun) {
      fillRoundRect(ctx, PAD, y, INNER, totalH, 16, p.card, p.cardBorder)
      setFont(ctx, 18, 700)
      ctx.fillStyle = p.ink
      ctx.textBaseline = 'top'
      ctx.fillText(title, bx, y + cardPadTop)
      if (subtitle) {
        setFont(ctx, 12, 400)
        ctx.fillStyle = p.muted
        ctx.fillText(fitText(ctx, subtitle, bw), bx, y + cardPadTop + 25)
      }
      renderBody(bx, y + cardPadTop + headerH, bw)
    }
    y += totalH + 18
  }

  // ---------- 2. Top N 总榜 ----------
  const topList = data.ranked.slice(0, opts.topCount)
  if (topList.length) {
    drawCardSection(
      `🏆 本场排行榜 Top ${topList.length}`,
      '按主观总评均分排序 · 展示各人打分、反差 Δ 与争议指数',
      (bx, by, bw) => {
        let cy = by
        const medalColors = ['#f59e0b', '#94a3b8', '#c2783a']
        topList.forEach((row, idx) => {
          const pills: Pill[] = []
          for (const who of members) {
            const sc = row.scores?.[who]
            if (typeof sc === 'number') {
              pills.push({ text: `${who} ${sc}`, bg: p.chipBg, color: p.chipText })
            }
          }
          if (row.div != null) {
            pills.push({
              text: fmtDiv(row.div),
              bg: row.div >= 0 ? p.posBg : p.negBg,
              color: row.div >= 0 ? p.posText : p.negText,
              bold: true
            })
          }
          if (row.hot) {
            pills.push({ text: `🔥 争议 ${row.std}`, bg: p.hotBg, color: p.hotText, bold: true })
          }
          if (row.favCount > 0) {
            pills.push({ text: `★ ${row.favCount}`, bg: p.accentSoft, color: p.fav, bold: true })
          }

          const contentX = bx + 44
          const contentW = bw - 44 - 84
          const pillsH = pills.length
            ? drawPillFlow(ctx, pills, contentX, cy + 48, contentW, true, {
                fontSize: 11,
                padX: 7,
                h: 21,
                gapX: 5,
                gapY: 5,
                maxRows: 2
              })
            : 0
          const rowH = Math.max(66, 48 + pillsH + 10)

          if (!dryRun) {
            if (idx > 0) {
              ctx.strokeStyle = p.divider
              ctx.lineWidth = 1
              ctx.beginPath()
              ctx.moveTo(bx, cy)
              ctx.lineTo(bx + bw, cy)
              ctx.stroke()
            }

            // 序号徽章
            const badgeY = cy + 14
            if (idx < 3) {
              fillRoundRect(ctx, bx, badgeY, 30, 30, 15, medalColors[idx])
              setFont(ctx, 14, 700)
              ctx.fillStyle = '#ffffff'
            } else {
              fillRoundRect(ctx, bx, badgeY, 30, 30, 10, p.subCard)
              setFont(ctx, 13, 700)
              ctx.fillStyle = p.muted
            }
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText(String(idx + 1), bx + 15, badgeY + 15.5)
            ctx.textAlign = 'left'

            // 曲名 + 类型胶囊
            let tx = contentX
            if (row.kind) {
              setFont(ctx, 11, 700)
              const kw = Math.ceil(ctx.measureText(row.kind).width) + 12
              fillRoundRect(ctx, tx, cy + 12, kw, 20, 6, p.kindBg)
              ctx.fillStyle = p.kindText
              ctx.textBaseline = 'middle'
              ctx.fillText(row.kind, tx + 6, cy + 22.5)
              tx += kw + 7
            }
            setFont(ctx, 15, 700)
            ctx.fillStyle = p.ink
            ctx.textBaseline = 'top'
            ctx.fillText(fitText(ctx, row.song, contentX + contentW - tx), tx, cy + 13)

            // 番剧 / 歌手副行
            const meta = [row.anime ? `《${row.anime}》` : '', row.artist].filter(Boolean).join(' · ')
            setFont(ctx, 12, 400)
            ctx.fillStyle = p.muted
            ctx.fillText(fitText(ctx, meta || `P${row.page}`, contentW), contentX, cy + 33)

            // 分数与标签胶囊
            if (pills.length) {
              drawPillFlow(ctx, pills, contentX, cy + 52, contentW, false, {
                fontSize: 11,
                padX: 7,
                h: 21,
                gapX: 5,
                gapY: 5,
                maxRows: 2
              })
            }

            // 右侧大号均分
            setFont(ctx, 25, 800)
            ctx.fillStyle = scoreColor(row.avg, p)
            ctx.textAlign = 'right'
            ctx.textBaseline = 'top'
            ctx.fillText(row.avg != null ? row.avg.toFixed(2).replace(/\.00$/, '.0') : '—', bx + bw, cy + 14)
            setFont(ctx, 11, 400)
            ctx.fillStyle = p.muted
            ctx.fillText(`${row.voters} 人打分`, bx + bw, cy + 44)
            ctx.textAlign = 'left'
          }

          cy += rowH + 4
        })
        return cy - by
      }
    )
  }

  // ---------- 3. 争议焦点 ----------
  const hotList = opts.showHot ? data.controversial.slice(0, 3) : []
  if (hotList.length) {
    drawCardSection(
      '🔥 争议焦点（吵最凶的曲子）',
      `总分标准差 ≥ ${data.summary.hotLine} 判定为吵翻，保留分歧现场`,
      (bx, by, bw) => {
        let cy = by
        hotList.forEach((row, idx) => {
          const scoreLine = row.details.map(d => `${d.person} ${d.score}`).join('   ·   ')
          const quotes = row.details
            .filter(d => d.comment)
            .slice(0, 2)
            .map(d => `${d.person}：“${d.comment}”`)
          const boxPad = 14
          const textW = bw - boxPad * 2
          setFont(ctx, 12, 400)
          const quoteLines: string[] = []
          for (const q of quotes) {
            quoteLines.push(...wrapText(ctx, q, textW, 1))
          }
          const cardH = 56 + (quoteLines.length ? quoteLines.length * 18 + 8 : 0)

          if (!dryRun) {
            fillRoundRect(ctx, bx, cy, bw, cardH, 12, p.subCard)
            setFont(ctx, 15, 700)
            ctx.fillStyle = p.ink
            ctx.textBaseline = 'top'
            ctx.fillText(fitText(ctx, `「${row.song}」${row.anime ? ` · 《${row.anime}》` : ''}`, textW - 92), bx + boxPad, cy + 12)

            // 右上标准差徽章
            const badge = `🔥 σ=${row.std}`
            setFont(ctx, 12, 700)
            const stW = Math.ceil(ctx.measureText(badge).width) + 14
            fillRoundRect(ctx, bx + bw - boxPad - stW, cy + 10, stW, 22, 11, p.hotBg)
            ctx.fillStyle = p.hotText
            ctx.textBaseline = 'middle'
            ctx.fillText(badge, bx + bw - boxPad - stW + 7, cy + 21.5)

            setFont(ctx, 12, 600)
            ctx.fillStyle = p.subInk
            ctx.textBaseline = 'top'
            ctx.fillText(fitText(ctx, scoreLine, textW), bx + boxPad, cy + 36)

            quoteLines.forEach((ql, qi) => {
              setFont(ctx, 12, 400)
              ctx.fillStyle = p.muted
              ctx.fillText(ql, bx + boxPad, cy + 58 + qi * 18)
            })
          }
          cy += cardH + (idx < hotList.length - 1 ? 10 : 0)
        })
        return cy - by
      }
    )
  }

  // ---------- 4. 反差名场面（双列：本格溢价 vs 套路罚分） ----------
  const hasDvg = opts.showDivergence && (data.premiums.length > 0 || data.penalties.length > 0)
  if (hasDvg) {
    drawCardSection(
      '⚖️ 反差名场面',
      '反差 Δ = 主观总评 − 维度参考分 · 正为情怀溢价，负为套路罚分',
      (bx, by, bw) => {
        const gap = 14
        const colW = (bw - gap) / 2
        const pre = data.premiums.slice(0, 2)
        const pen = data.penalties.slice(0, 2)
        const maxRows = Math.max(pre.length, pen.length, 1)
        const boxH = 42 + maxRows * 46 + 8

        const drawCol = (
          cx: number,
          label: string,
          rows: PosterRankRow[],
          isPos: boolean
        ) => {
          if (dryRun) return
          fillRoundRect(ctx, cx, by, colW, boxH, 12, p.subCard)
          setFont(ctx, 13, 700)
          ctx.fillStyle = isPos ? p.posText : p.negText
          ctx.textBaseline = 'top'
          ctx.fillText(label, cx + 14, by + 13)
          if (!rows.length) {
            setFont(ctx, 12, 400)
            ctx.fillStyle = p.muted
            ctx.fillText('本场暂无明显条目', cx + 14, by + 44)
            return
          }
          rows.forEach((r, i) => {
            const ry = by + 40 + i * 46
            setFont(ctx, 13, 600)
            ctx.fillStyle = p.ink
            ctx.fillText(fitText(ctx, `${i + 1}. ${r.song}`, colW - 88), cx + 14, ry)

            const tag = fmtDiv(r.div)
            setFont(ctx, 12, 700)
            const tw = Math.ceil(ctx.measureText(tag).width) + 12
            fillRoundRect(
              ctx,
              cx + colW - 14 - tw,
              ry - 2,
              tw,
              20,
              10,
              isPos ? p.posBg : p.negBg
            )
            ctx.fillStyle = isPos ? p.posText : p.negText
            ctx.textBaseline = 'middle'
            ctx.fillText(tag, cx + colW - 14 - tw + 6, ry + 8.5)

            setFont(ctx, 11, 400)
            ctx.fillStyle = p.muted
            ctx.textBaseline = 'top'
            ctx.fillText(
              fitText(
                ctx,
                `主观 ${r.avg ?? '—'} vs 参考 ${r.refAvg ?? '—'}${r.anime ? ` · ${r.anime}` : ''}`,
                colW - 28
              ),
              cx + 14,
              ry + 21
            )
          })
        }

        drawCol(bx, '💗 本格溢价（情怀拉满）', pre, true)
        drawCol(bx + colW + gap, '🧪 套路罚分（精致但腻）', pen, false)
        return boxH
      }
    )
  }

  // ---------- 5. 热门标签 ----------
  const tags = opts.showTags ? data.tagStats.slice(0, 10) : []
  if (tags.length) {
    drawCardSection('🏷️ 全场高频情绪标签', '', (bx, by, bw) => {
      const pills: Pill[] = tags.map((t, i) => ({
        text: `${t.name} × ${t.count}`,
        bg: i < 3 ? p.accentSoft : p.chipBg,
        color: i < 3 ? p.accent : p.chipText,
        bold: i < 3
      }))
      return drawPillFlow(ctx, pills, bx, by, bw, dryRun, {
        fontSize: 13,
        padX: 11,
        h: 28,
        gapX: 8,
        gapY: 8,
        maxRows: 3
      })
    })
  }

  // ---------- 6. 评委概况 ----------
  const persons = opts.showPersons ? data.personStats : []
  if (persons.length) {
    drawCardSection('👥 评委出手概况', '', (bx, by, bw) => {
      const cols = persons.length <= 1 ? 1 : 2
      const gap = 12
      const cardW = (bw - gap * (cols - 1)) / cols
      const cardH = 68
      const rows = Math.ceil(persons.length / cols)
      if (!dryRun) {
        persons.forEach((ps, idx) => {
          const r = Math.floor(idx / cols)
          const c = idx % cols
          const cx = bx + c * (cardW + gap)
          const cy = by + r * (cardH + gap)
          fillRoundRect(ctx, cx, cy, cardW, cardH, 12, p.subCard)
          setFont(ctx, 15, 700)
          ctx.fillStyle = p.ink
          ctx.textBaseline = 'top'
          ctx.fillText(fitText(ctx, ps.person, cardW - 120), cx + 14, cy + 12)

          setFont(ctx, 13, 700)
          ctx.fillStyle = scoreColor(ps.avgGiven, p)
          ctx.textAlign = 'right'
          ctx.fillText(ps.avgGiven != null ? `均分 ${ps.avgGiven}` : '未打分', cx + cardW - 14, cy + 13)
          ctx.textAlign = 'left'

          setFont(ctx, 12, 400)
          ctx.fillStyle = p.muted
          const sub = ps.topSong
            ? `评 ${ps.ratedCount} 首 · ★${ps.favCount} · 最爱「${ps.topSong.song}」(${ps.topSong.score})`
            : `评 ${ps.ratedCount} 首 · ★${ps.favCount}`
          ctx.fillText(fitText(ctx, sub, cardW - 28), cx + 14, cy + 39)
        })
      }
      return rows * cardH + Math.max(0, rows - 1) * gap
    })
  }

  // ---------- 7. AI 锐评摘录 ----------
  const aiSnippet = opts.showAi && data.aiReview ? extractAiHighlight(data.aiReview.text) : ''
  if (aiSnippet) {
    drawCardSection('✨ AI 锐评摘录', '', (bx, by, bw) => {
      setFont(ctx, 14, 400)
      const lines = wrapText(ctx, aiSnippet, bw - 34, 6)
      const boxH = Math.max(54, lines.length * 23 + 24)
      if (!dryRun) {
        fillRoundRect(ctx, bx, by, bw, boxH, 12, p.aiBg)
        fillRoundRect(ctx, bx + 10, by + 12, 4, boxH - 24, 2, p.aiBar)
        ctx.fillStyle = p.subInk
        ctx.textBaseline = 'top'
        lines.forEach((line, i) => {
          ctx.fillText(line, bx + 24, by + 12 + i * 23)
        })
      }
      return boxH
    })
  }

  // ---------- 8. 页脚落款 ----------
  const footerH = 38
  if (!dryRun) {
    setFont(ctx, 12, 400)
    ctx.fillStyle = p.muted
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(
      'Generated by OP/ED 鉴赏会  ·  主观总评独立  ·  允许情怀溢价与套路反差',
      WIDTH / 2,
      y + 12
    )
    ctx.textAlign = 'left'
  }
  return y + footerH
}

export function renderPosterCanvas(data: PosterData, opts: PosterOptions): HTMLCanvasElement {
  const measureCanvas = document.createElement('canvas')
  measureCanvas.width = WIDTH
  measureCanvas.height = 100
  const mctx = measureCanvas.getContext('2d')
  if (!mctx) throw new Error('浏览器不支持 Canvas 2D')
  const height = Math.max(360, Math.ceil(renderPass(mctx, data, opts, true)))

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * DPR
  canvas.height = height * DPR
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器不支持 Canvas 2D')
  ctx.scale(DPR, DPR)
  ctx.fillStyle = PALETTES[opts.theme].bg
  ctx.fillRect(0, 0, WIDTH, height)
  renderPass(ctx, data, opts, false)
  return canvas
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('生成 PNG 图片失败'))
    }, 'image/png')
  })
}

<template>
  <div class="page">
    <div class="head-row">
      <div>
        <h1 class="page-title">期次</h1>
        <p class="page-sub">每季鉴赏会建一期，贴 BV 号自动拉取分 P，边听边打分。</p>
      </div>
      <el-button type="primary" size="large" @click="showCreate = true">＋ 新建一期</el-button>
    </div>

    <el-alert
      v-if="config && config.persons.length === 0 && sessions.length === 0"
      type="warning"
      show-icon
      :closable="false"
      class="mb16"
    >
      还没有默认成员：可在<RouterLink to="/settings">设置页</RouterLink>添加，或新建一期后用「📨 邀请」让朋友自助加入。
    </el-alert>

    <el-card shadow="never" class="mb16 quickstart">
      <div class="qs-row">
        <span class="qs-title">⚡ 快速开始</span>
        <el-input
          v-model="quickInput"
          type="textarea"
          :autosize="{ minRows: 1, maxRows: 4 }"
          placeholder="临时场：粘贴或输入歌名，每行一首，回车直接开评；单行粘 BV 号/分享链接也行"
          @keydown.enter="onQuickEnter"
        />
        <el-button type="primary" :loading="quickCreating" @click="quickStart">开评 →</el-button>
      </div>
    </el-card>

    <el-card v-if="eligibleCount" class="mb16 aggregate" shadow="never">
      <div class="agg-row">
        <div>
          <b>🏆 全期总榜</b>
          <span class="agg-sub">跨期去重 · 歌手榜 · 番剧榜 · 各期回顾</span>
        </div>
        <div class="agg-btns">
          <el-button size="small" @click="preview(api.allReport('html', true))">预览</el-button>
          <el-button size="small" @click="download(api.allReport('html'))">HTML</el-button>
          <el-button size="small" @click="download(api.allReport('md'))">Markdown</el-button>
          <el-button size="small" @click="download(api.allReport('xlsx'))">Excel</el-button>
          <el-button size="small" @click="download(api.allReport('json'))">JSON</el-button>
        </div>
      </div>
    </el-card>

    <el-empty v-if="loaded && sessions.length === 0" description="还没有期次，点右上角「新建一期」开始" />

    <div class="session-list">
      <el-card v-for="s in sessions" :key="s.id" class="session-card" shadow="hover">
        <div class="sc-main">
          <div class="sc-title" @click="go(s.id)">
            <span class="sc-name">{{ s.name }}</span>
            <el-tag v-if="s.done" size="small" type="success" effect="plain">已完成</el-tag>
            <el-tag v-if="s.noGlobal" size="small" type="info" effect="plain">不计入总榜</el-tag>
            <el-tag
              v-if="s.parsedWeak"
              size="small"
              type="warning"
              effect="plain"
              :title="`${s.parsedWeak}/${s.parts || s.total} 首标题没解析完整，进工作台可 AI 识别补全`"
            >
              ⚠ {{ s.parsedWeak }} 首未识别
            </el-tag>
          </div>
          <div class="sc-meta">
            <a v-if="s.bvid" :href="`https://www.bilibili.com/video/${s.bvid}`" target="_blank">{{
              s.videoTitle || s.bvid
            }}</a>
            <span v-else>{{ s.videoTitle }}</span>
            · {{ s.createdAt.slice(0, 10) }} · {{ s.members || 0 }} 人 · 已评齐
            {{ s.complete || 0 }}/{{ s.total }}<span v-if="s.voted"> · 有分 {{ s.voted }}</span
            ><span v-if="s.skipped"> · 跳过 {{ s.skipped }}</span>
          </div>
          <el-progress
            :percentage="s.total ? Math.round(((s.complete || 0) / s.total) * 100) : 0"
            :stroke-width="8"
            :show-text="false"
          />
        </div>
        <div class="sc-actions" @click.stop>
          <el-button type="primary" class="sc-action sc-action-primary" @click="go(s.id)">
            {{ s.done ? '查看本期' : '继续打分' }}
          </el-button>
          <el-button class="sc-action" @click="openInvite(s)">邀请</el-button>
          <el-dropdown trigger="click" placement="bottom-end">
            <el-button class="sc-action sc-action-report">报告</el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="preview(api.sessionReport(s.id, 'html', true))"
                  >预览排行榜</el-dropdown-item
                >
                <el-dropdown-item @click="openPoster(s.id)"
                  >🖼 战报长图（发群）</el-dropdown-item
                >
                <el-dropdown-item divided @click="download(api.sessionReport(s.id, 'html'))"
                  >下载 HTML</el-dropdown-item
                >
                <el-dropdown-item @click="download(api.sessionReport(s.id, 'md'))"
                  >下载 Markdown</el-dropdown-item
                >
                <el-dropdown-item @click="download(api.sessionReport(s.id, 'xlsx'))"
                  >下载 Excel</el-dropdown-item
                >
                <el-dropdown-item @click="download(api.sessionReport(s.id, 'json'))"
                  >导出 JSON</el-dropdown-item
                >
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-dropdown trigger="click" placement="bottom-end">
            <el-button class="sc-action sc-action-more" aria-label="更多操作" title="更多操作">
              <span aria-hidden="true">⋯</span>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="download(api.sheetUrl(s.id))">
                  下载离线打分单
                </el-dropdown-item>
                <el-dropdown-item @click="openInvite(s)">📨 邀请朋友（链接/二维码）</el-dropdown-item>
                <el-dropdown-item @click="pickImport(s)">导入打分单…</el-dropdown-item>
                <el-dropdown-item divided @click="toggleNoGlobal(s)">
                  {{ s.noGlobal ? '✓ 恢复计入全期总榜' : '不计入全期总榜' }}
                </el-dropdown-item>
                <el-dropdown-item divided @click="router.push(`/session/${s.id}/settings`)">
                  ⚙ 本期设置
                </el-dropdown-item>
                <el-dropdown-item @click="rename(s)">重命名</el-dropdown-item>
                <el-dropdown-item v-if="s.done" @click="reopen(s)">重新开放评分</el-dropdown-item>
                <el-dropdown-item v-else @click="finish(s)">结束本场并锁定</el-dropdown-item>
                <el-dropdown-item divided @click="remove(s)">
                  <span style="color: #f56c6c">删除这一期</span>
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-card>
    </div>

    <InviteDialog
      v-model="inviteOpen"
      :session="inviteSession"
      @changed="onInviteChanged"
    />

    <PosterDialog
      v-model="posterOpen"
      :session-id="posterSessionId"
    />

    <el-dialog v-model="showCreate" title="新建一期" width="560px">
      <el-tabs v-model="createTab">
        <el-tab-pane label="B 站视频导入" name="bvid">
          <el-form label-position="top">
            <el-form-item label="视频链接或 BV 号">
              <el-input
                v-model="createForm.bvidInput"
                placeholder="直接粘贴分享链接即可，自动提取 BV 号"
                :disabled="creating"
              />
            </el-form-item>
            <el-form-item label="期名（可选，默认取视频标题）">
              <el-input v-model="createForm.name" placeholder="如：2026年7月新番鉴赏会" />
            </el-form-item>
          </el-form>
        </el-tab-pane>
        <el-tab-pane label="手动粘贴列表" name="manual">
          <el-form label-position="top">
            <el-form-item label="期名">
              <el-input v-model="createForm.manualTitle" placeholder="如：2026年7月新番鉴赏会" />
            </el-form-item>
            <el-form-item label="曲目列表（每行一首）">
              <el-input
                v-model="createForm.lines"
                type="textarea"
                :rows="10"
                placeholder="每行一个分 P 标题，格式不限，能解析就解析，解析不了的按原样打分"
              />
            </el-form-item>
          </el-form>
        </el-tab-pane>
      </el-tabs>
      <template #footer>
        <el-button @click="showCreate = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="create">创建并开始打分</el-button>
      </template>
    </el-dialog>

    <input
      ref="fileInput"
      type="file"
      accept=".json,application/json"
      multiple
      style="display: none"
      @change="onImportFiles"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { RouterLink } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api, download, ApiError } from '../api'
import InviteDialog from '../components/InviteDialog.vue'
import PosterDialog from '../components/PosterDialog.vue'
import type { Config, Session, SessionMeta, StageState } from '../types'

const router = useRouter()
const sessions = ref<SessionMeta[]>([])
const config = ref<Config | null>(null)
const loaded = ref(false)
const showCreate = ref(false)
const creating = ref(false)
const createTab = ref('bvid')
const createForm = ref({ bvidInput: '', name: '', manualTitle: '', lines: '' })
const fileInput = ref<HTMLInputElement | null>(null)
const inviteOpen = ref(false)
const inviteSession = ref<Session | null>(null)
const posterOpen = ref(false)
const posterSessionId = ref('')
let importTarget = ''

function openPoster(id: string) {
  posterSessionId.value = id
  posterOpen.value = true
}

async function refresh() {
  sessions.value = await api.listSessions()
  loaded.value = true
}

onMounted(async () => {
  config.value = await api.getConfig()
  await refresh()
})

function go(id: string, invite = false) {
  // 手机（<768px）进个人打分页，电脑进工作台
  const mobile = window.matchMedia('(max-width: 768px)').matches
  const path = `/session/${id}/${mobile ? 'sheet' : 'work'}`
  // 刚建好一期：电脑端直接把邀请弹窗打开，方便马上把链接发给朋友
  router.push(invite && !mobile ? { path, query: { invite: '1' } } : path)
}

// ---------- ⚡ 快速开始：临时三五首歌，粘贴回车直接开评 ----------
const quickInput = ref('')
const quickCreating = ref(false)

function onQuickEnter(e: KeyboardEvent) {
  if (e.isComposing) return // 中文输入法选词回车不触发
  e.preventDefault()
  quickStart()
}

async function quickStart() {
  const lines = quickInput.value
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
  if (!lines.length) {
    ElMessage.warning('先输入或粘贴歌名，每行一首')
    return
  }
  quickCreating.value = true
  try {
    let payload: Record<string, unknown>
    const bv = lines.length === 1 ? extractBv(lines[0]) : ''
    const isVideoLink =
      /^BV[a-zA-Z0-9]{8,12}$/.test(bv) || (lines.length === 1 && /b23\.tv/i.test(lines[0]))
    if (lines.length === 1 && isVideoLink) {
      payload = { mode: 'bvid', bvid: lines[0], name: '' }
    } else {
      const first = lines[0].replace(/^【[^】]*】/, '').slice(0, 24)
      payload = {
        mode: 'manual',
        lines,
        name: lines.length > 1 ? `「${first}」等${lines.length}首` : `「${first}」`,
        manualTitle: ''
      }
    }
    const session = await api.createSession(payload)
    quickInput.value = ''
    ElMessage.success(`已导入 ${session.parts.length} 个分P`)
    go(session.id)
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    quickCreating.value = false
  }
}

// ---------- 不计入全期总榜（轻量临时场隔离数据） ----------
const eligibleCount = computed(() => sessions.value.filter(s => !s.noGlobal).length)

async function toggleNoGlobal(s: SessionMeta) {
  await api.updateSessionMeta(s.id, { noGlobal: !s.noGlobal })
  ElMessage.success(!s.noGlobal ? '已排除出全期总榜' : '已恢复计入全期总榜')
  refresh()
}

function preview(url: string) {
  window.open(url, '_blank')
}

function extractBv(input: string): string {
  const m = input.trim().match(/(BV[a-zA-Z0-9]{8,12})/)
  return m ? m[1] : input.trim()
}

async function create() {
  creating.value = true
  try {
    let session
    if (createTab.value === 'bvid') {
      session = await api.createSession({
        mode: 'bvid',
        bvid: extractBv(createForm.value.bvidInput),
        name: createForm.value.name
      })
    } else {
      session = await api.createSession({
        mode: 'manual',
        manualTitle: createForm.value.manualTitle,
        name: createForm.value.manualTitle,
        lines: createForm.value.lines.split('\n')
      })
    }
    showCreate.value = false
    const extra = (session as Session & { enhancedByDesc?: number }).enhancedByDesc
    ElMessage.success(
      `已导入 ${session.parts.length} 个分P` + (extra ? `，简介辅助解析 ${extra} 首` : '')
    )
    go(session.id, true)
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    creating.value = false
  }
}

async function rename(s: SessionMeta) {
  try {
    const { value } = await ElMessageBox.prompt('新的期名', '重命名', {
      inputValue: s.name,
      inputValidator: v => !!v?.trim() || '不能为空'
    })
    await api.updateSessionMeta(s.id, { name: value.trim() })
    ElMessage.success('已重命名')
    refresh()
  } catch {
    /* 取消 */
  }
}

// ---------- 邀请朋友 ----------
async function openInvite(s: SessionMeta) {
  try {
    inviteSession.value = await api.getSession(s.id)
    inviteOpen.value = true
  } catch (e) {
    ElMessage.error((e as Error).message)
  }
}

function onInviteChanged(patch: { pin?: string; stage?: StageState }) {
  if (!inviteSession.value) return
  if (patch.pin !== undefined) inviteSession.value.pin = patch.pin
  if (patch.stage) inviteSession.value.stage = patch.stage
}

// ---------- 结束本场 / 重新开放 ----------
async function finish(s: SessionMeta) {
  try {
    await ElMessageBox.confirm(
      '结束后所有人的评分都会锁定，不能再改；大屏和排行榜仍可查看。想补分可以随时重新开放。',
      '结束本场',
      { type: 'warning', confirmButtonText: '结束并锁定', cancelButtonText: '再等等' }
    )
  } catch {
    return
  }
  try {
    const r = await api.finishSession(s.id)
    ElMessage.success(`已结束并锁定（本次有 ${r.missingCount} 首没评齐）`)
  } catch (e) {
    const err = e as ApiError
    const body = err.body as {
      code?: string
      missing?: Array<{ page: number; song: string; missing: string[] }>
    } | null
    if (body?.code !== 'MISSING_REVIEWS' || !body.missing?.length) {
      ElMessage.error(err.message)
      return
    }
    const lines = body.missing
      .slice(0, 8)
      .map(m => `P${m.page}「${m.song}」还差 ${m.missing.join('、')}`)
      .join('\n')
    const more = body.missing.length > 8 ? `\n…另有 ${body.missing.length - 8} 首` : ''
    try {
      await ElMessageBox.confirm(
        `还有 ${body.missing.length} 首没评齐：\n\n${lines}${more}\n\n仍要结束并锁定吗？`,
        '有漏评',
        {
          type: 'warning',
          confirmButtonText: '仍要结束',
          cancelButtonText: '先补分',
          customStyle: { whiteSpace: 'pre-wrap' }
        }
      )
    } catch {
      return
    }
    try {
      await api.finishSession(s.id, true)
      ElMessage.warning('已结束并锁定，漏评记录在报告里仍能看到')
    } catch (err2) {
      ElMessage.error((err2 as Error).message)
    }
  }
  refresh()
}

async function reopen(s: SessionMeta) {
  try {
    await api.reopenSession(s.id)
    ElMessage.success('已重新开放，大家现在可以继续改分')
    refresh()
  } catch (e) {
    ElMessage.error((e as Error).message)
  }
}

async function remove(s: SessionMeta) {
  try {
    await ElMessageBox.confirm(
      `删除「${s.name}」及全部打分记录？此操作不可恢复。`,
      '删除期次',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  await api.deleteSession(s.id)
  ElMessage.success('已删除')
  refresh()
}

// ---------- 个人打分单（线上会议场景） ----------
function pickImport(s: SessionMeta) {
  importTarget = s.id
  fileInput.value?.click()
}

async function onImportFiles(e: Event) {
  const input = e.target as HTMLInputElement
  const files = input.files
  if (!files?.length) return
  const sheets: unknown[] = []
  try {
    for (const f of Array.from(files)) {
      sheets.push(JSON.parse(await f.text()))
    }
  } catch {
    ElMessage.error('有文件不是合法的 JSON 打分单')
    input.value = ''
    return
  }
  try {
    const r = await api.importSheets(importTarget, sheets)
    ElMessage.success(
      `导入成功：${r.scores} 个分数、${r.favorites} 个收藏` +
        (r.tags ? `、${r.tags} 个标签` : '') +
        (r.invalid ? `；${r.invalid} 个超出范围的分数已跳过` : '') +
        (r.addedPersons.length ? `；${r.addedPersons.join('、')} 已加入本场成员` : '')
    )
    config.value = await api.getConfig()
    refresh()
  } catch (err) {
    ElMessage.error((err as Error).message)
  }
  input.value = ''
}
</script>

<style scoped>
.head-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 18px;
}
.page-title {
  margin: 0 0 4px;
  font-size: 24px;
}
.page-sub {
  margin: 0;
  color: #9499a0;
  font-size: 13.5px;
}
.mb16 {
  margin-bottom: 16px;
}
.quickstart :deep(.el-card__body) {
  padding: 12px 16px;
}
.qs-row {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.qs-title {
  font-weight: 600;
  white-space: nowrap;
  padding-top: 5px;
  color: #fb7299;
}
.aggregate :deep(.el-card__body) {
  padding: 14px 18px;
}
.agg-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.agg-sub {
  margin-left: 12px;
  color: #9499a0;
  font-size: 13px;
  font-weight: 400;
}
.agg-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.session-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.session-card :deep(.el-card__body) {
  display: flex;
  gap: 18px;
  align-items: center;
}
.sc-main {
  flex: 1;
  min-width: 0;
}
.sc-title {
  cursor: pointer;
}
.sc-name {
  font-size: 17px;
  font-weight: 600;
  margin-right: 8px;
}
.sc-title:hover .sc-name {
  color: #fb7299;
}
.sc-meta {
  color: #9499a0;
  font-size: 13px;
  margin: 4px 0 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sc-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
  max-width: 100%;
}
.agg-btns :deep(.el-button + .el-button),
.sc-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}
.sc-action {
  height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  font-weight: 500;
  --el-button-text-color: #414855;
  --el-button-border-color: #e0e4eb;
  --el-button-hover-text-color: #8e214a;
  --el-button-hover-border-color: #edc7d5;
  --el-button-hover-bg-color: #fff4f8;
  --el-button-active-text-color: #8e214a;
  --el-button-active-border-color: #e4acc1;
  --el-button-active-bg-color: #fce8f0;
}
.sc-action-primary {
  font-weight: 600;
  --el-button-bg-color: #ac2559;
  --el-button-border-color: #ac2559;
  --el-button-text-color: #fff;
  --el-button-hover-bg-color: #91204b;
  --el-button-hover-border-color: #91204b;
  --el-button-hover-text-color: #fff;
  --el-button-active-bg-color: #7b1b40;
  --el-button-active-border-color: #7b1b40;
  --el-button-active-text-color: #fff;
}
.sc-action:focus-visible {
  outline: 2px solid #ac2559;
  outline-offset: 2px;
}
.sc-action-report {
  gap: 7px;
}
.sc-action-report::after {
  content: '';
  width: 5px;
  height: 5px;
  border: solid currentColor;
  border-width: 0 1.5px 1.5px 0;
  transform: translateY(-1px) rotate(45deg);
}
.sc-action-more {
  width: 36px;
  padding: 0;
  font-size: 20px;
  line-height: 1;
  --el-button-bg-color: #f6f7fa;
  --el-button-border-color: #f6f7fa;
}
@media (max-width: 720px) {
  .session-card :deep(.el-card__body) {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
    padding: 16px;
  }
}
@media (max-width: 380px) {
  .sc-actions { gap: 6px; }
  .sc-action:not(.sc-action-more) { padding-inline: 9px; }
}
@media (pointer: coarse) {
  .sc-action { height: 44px; }
  .sc-action-more { width: 44px; }
}
</style>

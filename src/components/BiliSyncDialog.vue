<template>
  <el-dialog
    v-model="open"
    title="🔗 B站自动切歌联动"
    width="560px"
    @open="refreshStatus"
  >
    <div class="bs-status" :class="{ on: isActive }">
      <span class="bs-dot"></span>
      <div class="bs-status-body">
        <div class="bs-status-title">
          <template v-if="statusText">{{ statusText }}</template>
          <template v-else>等待 B 站播放器同步信号</template>
        </div>
        <div class="bs-status-sub">
          B 站播完自动连播下一 P 或手动切分 P 时，工作台、悬浮窗、大屏和同学手机会同时切到新曲。
        </div>
      </div>
      <el-button size="small" text :loading="loading" @click="refreshStatus">刷新</el-button>
    </div>

    <div class="bs-toggle">
      <div>
        <div class="bs-toggle-title">工作台与悬浮面板跟随 B 站切歌</div>
        <div class="bs-toggle-sub">
          开启后，收到 B 站切 P 信号时自动切到对应曲目（大屏和手机默认始终跟随）。
        </div>
      </div>
      <el-switch v-model="follow" />
    </div>

    <div class="bs-steps">
      <div class="bs-step-head">一次安装，后续每一季合集按 BV 号自动识别</div>
      <ol>
        <li>浏览器先装好脚本管理器（如 <b>Tampermonkey</b>、<b>Violentmonkey</b> 或 <b>ScriptCat</b>）。</li>
        <li>点下方「一键安装脚本」直接拉起安装页；或复制脚本代码新建一条用户脚本保存。</li>
        <li>打开或刷新本场对应的 B 站合集页面，切换分 P 即可看到右下角弹出「🎵 鉴赏会已同步」提示。</li>
      </ol>
      <div class="bs-actions">
        <el-button type="primary" @click="installScript">⚡ 一键安装脚本</el-button>
        <el-button :loading="copying" @click="copyScript">📋 复制脚本代码</el-button>
        <el-button @click="downloadScript">⬇ 下载 .user.js</el-button>
      </div>
    </div>

    <div class="bs-test" v-if="currentPage">
      <span class="bs-test-tip">想验证三端联动效果？可以直接模拟一次当前曲同步：</span>
      <el-button size="small" :loading="testing" @click="testSync">
        🧪 测试同步 P{{ currentPage }}
      </el-button>
    </div>

    <template #footer>
      <el-button @click="open = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { api, download } from '../api'
import type { BiliSyncRecord } from '../types'

const props = defineProps<{
  modelValue: boolean
  sessionId: string
  bvid: string
  currentPage: number | null
  currentCid: number
  followBili: boolean
  lastSync: BiliSyncRecord | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', v: boolean): void
  (e: 'update:followBili', v: boolean): void
  (e: 'synced', record: BiliSyncRecord | null): void
}>()

const open = computed({
  get: () => props.modelValue,
  set: v => emit('update:modelValue', v)
})

const follow = computed({
  get: () => props.followBili,
  set: v => emit('update:followBili', v)
})

const loading = ref(false)
const copying = ref(false)
const testing = ref(false)
const record = ref<BiliSyncRecord | null>(props.lastSync)

const effectiveRecord = computed(() => record.value || props.lastSync)

const isActive = computed(() => {
  const at = effectiveRecord.value?.at
  if (!at) return false
  return Date.now() - new Date(at).getTime() < 20 * 60 * 1000
})

const statusText = computed(() => {
  const r = effectiveRecord.value
  if (!r) return ''
  const t = new Date(r.at).toLocaleTimeString('zh-CN')
  return `已联动 · 最近同步 P${r.page}${r.song ? `「${r.song}」` : ''}（${t}）`
})

async function refreshStatus() {
  loading.value = true
  try {
    const r = await api.getBiliSyncStatus(props.sessionId)
    record.value = r.session
    emit('synced', r.session)
  } catch {
    /* 静默 */
  } finally {
    loading.value = false
  }
}

function installScript() {
  window.open(api.biliUserscriptUrl(false), '_blank')
}

function downloadScript() {
  download(api.biliUserscriptUrl(true))
}

async function copyScript() {
  copying.value = true
  try {
    const code = await api.getBiliUserscriptText()
    await navigator.clipboard.writeText(code)
    ElMessage.success('已复制同步脚本，去油猴扩展新建脚本粘贴保存即可')
  } catch (e) {
    ElMessage.error((e as Error).message || '复制失败，请点「下载 .user.js」')
  } finally {
    copying.value = false
  }
}

async function testSync() {
  if (!props.currentPage) return
  testing.value = true
  try {
    const r = await api.biliSyncNow({
      sessionId: props.sessionId,
      bvid: props.bvid || undefined,
      page: props.currentPage,
      cid: props.currentCid || undefined
    })
    if (r.matched) {
      ElMessage.success(`同步链路正常：当前已对准 P${r.page}${r.song ? `「${r.song}」` : ''}`)
      await refreshStatus()
    } else {
      ElMessage.warning('未匹配到当前期次')
    }
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    testing.value = false
  }
}
</script>

<style scoped>
.bs-status {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #f6f7fb;
  border: 1px solid #e6e9f0;
  margin-bottom: 14px;
}
.bs-status.on {
  background: #f0fdf4;
  border-color: #bbf7d0;
}
.bs-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #9ca3af;
  margin-top: 5px;
  flex-shrink: 0;
}
.bs-status.on .bs-dot {
  background: #22c55e;
  box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.22);
}
.bs-status-body {
  flex: 1;
  min-width: 0;
}
.bs-status-title {
  font-size: 14px;
  font-weight: 600;
  color: #18191c;
}
.bs-status-sub {
  font-size: 12px;
  color: #6b7280;
  margin-top: 3px;
  line-height: 1.5;
}
.bs-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid #e6e9f0;
  margin-bottom: 14px;
}
.bs-toggle-title {
  font-size: 14px;
  font-weight: 600;
  color: #18191c;
}
.bs-toggle-sub {
  font-size: 12px;
  color: #6b7280;
  margin-top: 2px;
}
.bs-steps {
  padding: 12px 14px;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid #e6e9f0;
  margin-bottom: 12px;
}
.bs-step-head {
  font-size: 13px;
  font-weight: 600;
  color: #18191c;
  margin-bottom: 6px;
}
.bs-steps ol {
  margin: 0 0 12px;
  padding-left: 18px;
  font-size: 12.5px;
  color: #4b5563;
  line-height: 1.75;
}
.bs-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.bs-test {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 4px 0;
  font-size: 12px;
  color: #6b7280;
}
</style>

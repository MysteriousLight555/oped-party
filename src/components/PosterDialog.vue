<template>
  <el-dialog
    v-model="open"
    title="🖼 战报长图（发群专用）"
    width="860px"
    top="4vh"
    :close-on-click-modal="false"
    @open="loadAndRender"
  >
    <div v-if="loading" class="pd-state">正在整理本场数据并绘制高清战报…</div>
    <el-alert v-else-if="err" type="error" :closable="false" show-icon :title="err" />
    <div v-else-if="data && !data.ranked.length" class="pd-state">
      本场还没有任何评分，先打几首歌再生成战报长图吧。
    </div>
    <template v-else-if="data">
      <div class="pd-bar">
        <div class="pd-group">
          <span class="pd-label">榜单</span>
          <el-radio-group v-model="opts.topCount" size="small">
            <el-radio-button :value="5">Top 5</el-radio-button>
            <el-radio-button :value="10">Top 10</el-radio-button>
            <el-radio-button :value="15">Top 15</el-radio-button>
          </el-radio-group>
        </div>
        <div class="pd-group">
          <span class="pd-label">风格</span>
          <el-radio-group v-model="opts.theme" size="small">
            <el-radio-button value="light">浅色画报</el-radio-button>
            <el-radio-button value="dark">暗夜沙龙</el-radio-button>
          </el-radio-group>
        </div>
        <div class="pd-checks">
          <el-checkbox v-if="data.controversial.length" v-model="opts.showHot" size="small">
            争议焦点
          </el-checkbox>
          <el-checkbox
            v-if="data.premiums.length || data.penalties.length"
            v-model="opts.showDivergence"
            size="small"
          >
            反差榜
          </el-checkbox>
          <el-checkbox v-if="data.tagStats.length" v-model="opts.showTags" size="small">
            热门标签
          </el-checkbox>
          <el-checkbox v-if="data.personStats.length" v-model="opts.showPersons" size="small">
            评委概况
          </el-checkbox>
          <el-checkbox v-if="data.aiReview" v-model="opts.showAi" size="small">
            AI 锐评
          </el-checkbox>
        </div>
      </div>

      <div class="pd-preview">
        <img v-if="previewUrl" :src="previewUrl" alt="战报长图预览" class="pd-img" />
      </div>
    </template>

    <template #footer>
      <div class="pd-footer">
        <span class="pd-hint" v-if="imgSize">高清 2× PNG（{{ imgSize }}），可直接发微信/QQ 群</span>
        <span v-else></span>
        <div class="pd-btns">
          <el-button @click="open = false">关闭</el-button>
          <el-button
            :disabled="!canExport"
            :loading="copying"
            @click="copyImage"
            title="复制 PNG 到剪贴板，直接在微信/QQ 群里 Ctrl+V 粘贴发送"
          >
            📋 复制图片
          </el-button>
          <el-button type="primary" :disabled="!canExport" :loading="saving" @click="savePng">
            ⬇ 保存 PNG
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { api } from '../api'
import {
  canvasToPngBlob,
  DEFAULT_POSTER_OPTIONS,
  renderPosterCanvas,
  type PosterOptions
} from '../poster'
import type { PosterData } from '../types'

const props = defineProps<{
  modelValue: boolean
  sessionId: string
  beforeFetch?: () => Promise<unknown>
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', v: boolean): void
}>()

const open = computed({
  get: () => props.modelValue,
  set: v => emit('update:modelValue', v)
})

const opts = reactive<PosterOptions>({ ...DEFAULT_POSTER_OPTIONS })
const loading = ref(false)
const err = ref('')
const data = ref<PosterData | null>(null)
const previewUrl = ref('')
const imgSize = ref('')
const saving = ref(false)
const copying = ref(false)
let latestCanvas: HTMLCanvasElement | null = null

const canExport = computed(() => Boolean(data.value?.ranked.length && latestCanvas))

function revokePreview() {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
  }
}

async function rerender() {
  if (!data.value || !data.value.ranked.length) return
  try {
    const canvas = renderPosterCanvas(data.value, opts)
    latestCanvas = canvas
    const blob = await canvasToPngBlob(canvas)
    revokePreview()
    previewUrl.value = URL.createObjectURL(blob)
    imgSize.value = `${canvas.width}×${canvas.height} · ${(blob.size / 1024).toFixed(0)} KB`
  } catch (e) {
    err.value = (e as Error).message || '绘制失败'
  }
}

async function loadAndRender() {
  if (!props.sessionId) return
  loading.value = true
  err.value = ''
  data.value = null
  latestCanvas = null
  imgSize.value = ''
  revokePreview()
  try {
    if (props.beforeFetch) await props.beforeFetch()
    data.value = await api.getPosterData(props.sessionId)
    if (data.value.ranked.length) {
      await rerender()
    }
  } catch (e) {
    err.value = (e as Error).message || '读取战报数据失败'
  } finally {
    loading.value = false
  }
}

watch(
  () => [
    opts.theme,
    opts.topCount,
    opts.showHot,
    opts.showDivergence,
    opts.showTags,
    opts.showPersons,
    opts.showAi
  ],
  () => {
    if (open.value && data.value?.ranked.length) void rerender()
  }
)

function cleanFilename(name: string): string {
  return (name || 'oped-party').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60)
}

async function savePng() {
  if (!latestCanvas || !data.value) return
  saving.value = true
  try {
    const blob = await canvasToPngBlob(latestCanvas)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${cleanFilename(data.value.session.name)}-战报长图.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    ElMessage.success('战报长图已保存')
  } catch (e) {
    ElMessage.error((e as Error).message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function copyImage() {
  if (!latestCanvas) return
  const ClipboardItemCtor = (
    window as unknown as { ClipboardItem?: new (items: Record<string, Blob>) => ClipboardItem }
  ).ClipboardItem
  if (!navigator.clipboard?.write || !ClipboardItemCtor) {
    ElMessage.warning('当前浏览器不支持直接复制图片，请点「保存 PNG」')
    return
  }
  copying.value = true
  try {
    const blob = await canvasToPngBlob(latestCanvas)
    await navigator.clipboard.write([new ClipboardItemCtor({ 'image/png': blob })])
    ElMessage.success('已复制战报图片，可直接去群里粘贴发送')
  } catch {
    ElMessage.warning('剪贴板写入被拒绝（非本机/HTTPS 限制），请改用「保存 PNG」')
  } finally {
    copying.value = false
  }
}

onBeforeUnmount(() => {
  revokePreview()
})
</script>

<style scoped>
.pd-state {
  text-align: center;
  color: #6b7280;
  padding: 40px 16px;
  font-size: 14px;
}
.pd-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 18px;
  padding: 10px 14px;
  margin-bottom: 12px;
  background: #f6f7fb;
  border-radius: 10px;
}
.pd-group {
  display: flex;
  align-items: center;
  gap: 8px;
}
.pd-label {
  font-size: 12px;
  color: #6b7280;
  font-weight: 600;
}
.pd-checks {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
}
.pd-preview {
  max-height: 62vh;
  overflow: auto;
  border-radius: 12px;
  background: #e9ecf3;
  padding: 14px;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}
.pd-img {
  width: 100%;
  max-width: 680px;
  height: auto;
  border-radius: 10px;
  box-shadow: 0 8px 28px rgba(15, 23, 42, 0.16);
  display: block;
}
.pd-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.pd-hint {
  font-size: 12px;
  color: #6b7280;
}
.pd-btns {
  display: flex;
  gap: 8px;
}
</style>

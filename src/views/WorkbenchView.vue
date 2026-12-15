<template>
  <div class="page" v-if="session && cfg">
    <div class="wb-head">
      <el-button text @click="leave">← 返回</el-button>
      <div class="wb-title">
        <b>{{ session.name }}</b>
        <span class="wb-sub">
          已评齐 {{ completeCount }}/{{ totalActive }} · 有分 {{ votedCount }} ·
          <span
            :class="['sav', saveStatus, { clickable: saveStatus === 'error' }]"
            :title="saveStatus === 'error' ? `${saveError}（点这里重试）` : ''"
            @click="retrySave"
            >{{ saveText }}</span
          >
          <span v-if="session.followGlobal" class="cfgtag">跟随全局</span>
          <span v-else-if="session.settings" class="cfgtag" title="参与人/维度/标签为本期独立快照，与全局解耦">本期独立配置</span>
        </span>
      </div>
      <el-button @click="openInvite" title="生成这一期的参与链接和二维码">📨 邀请</el-button>
      <el-button @click="openPip" title="置顶小窗，全屏看视频时也能打分">📺 悬浮</el-button>
      <el-button @click="openStage" title="大字只读屏，共享到腾讯会议让大家实时看到进度">🖥 大屏</el-button>
      <el-button @click="openLiveStats" title="查看当前已评曲目的实时 Top 榜与争议焦点">📊 实时榜</el-button>
      <el-dropdown trigger="click">
        <el-button :loading="ncmBatching || ncmHearting || ncmSyncing || ncmUndoing">
          🎵 网易云<template v-if="ncmUnmatchedCount">（{{ ncmUnmatchedCount }}）</template> ▾
        </el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item :disabled="ncmBatching" @click="ncmBatch">
              🎵 批量匹配未关联分P{{ ncmUnmatchedCount ? `（剩 ${ncmUnmatchedCount} 首）` : '' }}
            </el-dropdown-item>
            <el-dropdown-item divided :disabled="ncmHearting" @click="ncmHeartFav">
              ❤ 同步★收藏到红心
            </el-dropdown-item>
            <el-dropdown-item :disabled="ncmSyncing" @click="ncmSyncFav">
              ★ 同步★收藏到目标歌单
            </el-dropdown-item>
            <el-dropdown-item divided :disabled="ncmUndoing" @click="ncmUndo">
              ↩ 撤销本期同步
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-button @click="jumpNextPending">下一个待评 →</el-button>
      <el-dropdown trigger="click">
        <el-button>报告 ↓</el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item @click="preview(api.sessionReport(session.id, 'html', true))">
              预览排行榜
            </el-dropdown-item>
            <el-dropdown-item @click="posterOpen = true">
              🖼 战报长图（发群）
            </el-dropdown-item>
            <el-dropdown-item divided @click="prefetchLyrics" :disabled="lyricPrefetching">
              📄 预取歌词（报告附歌词本）
            </el-dropdown-item>
            <el-dropdown-item divided @click="download(api.sessionReport(session.id, 'html'))">
              下载 HTML
            </el-dropdown-item>
            <el-dropdown-item @click="download(api.sessionReport(session.id, 'md'))">
              下载 Markdown
            </el-dropdown-item>
            <el-dropdown-item @click="download(api.sessionReport(session.id, 'xlsx'))">
              下载 Excel
            </el-dropdown-item>
            <el-dropdown-item @click="download(api.sessionReport(session.id, 'json'))">
              导出 JSON
            </el-dropdown-item>
            <el-dropdown-item v-if="!session.done" divided @click="finishParty">
              🏁 结束本场并锁定
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <el-dropdown trigger="click">
        <el-button :loading="syncPartsLoading || aiParseLoading || aiLoading">更多 ▾</el-button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item @click="openMembers">👥 本场成员（{{ members.length }}）</el-dropdown-item>
            <el-dropdown-item @click="router.push(`/session/${sessionId}/settings`)">
              ⚙ 本期设置
            </el-dropdown-item>
            <el-dropdown-item
              v-if="session.bvid"
              divided
              :disabled="syncPartsLoading"
              @click="syncParts"
            >
              🔄 同步分P（拉取更新）
            </el-dropdown-item>
            <el-dropdown-item :divided="!session.bvid" @click="biliSyncOpen = true">
              🔗 B站自动切歌{{ biliSyncActive ? '（已联动）' : '' }}
            </el-dropdown-item>
            <el-dropdown-item divided :disabled="aiParseLoading" @click="aiParse">
              🤖 AI 识别标题{{ weakParsedCount ? `（${weakParsedCount} 首待补）` : '' }}
            </el-dropdown-item>
            <el-dropdown-item :disabled="aiLoading" @click="openAi">✨ AI 锐评</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </div>

    <el-alert
      v-if="weakParsedCount > 0"
      type="warning"
      show-icon
      :closable="false"
      class="mb12"
    >
      <template #title>
        有 {{ weakParsedCount }} 首标题没解析完整（类型 / 番剧 / 曲名有空缺）
      </template>
      <div class="weak-row">
        <span>只补空缺，不覆盖已解析和人工修正的内容，也可逐首「修正信息」。</span>
        <el-button size="small" type="warning" plain :loading="aiParseLoading" @click="aiParse">
          🤖 AI 识别补全
        </el-button>
      </div>
    </el-alert>

    <el-alert v-if="members.length === 0" type="warning" show-icon :closable="false" class="mb12">
      本场还没有成员：点上方「📨 邀请」把链接发给朋友，他们加入后会自动进名单；你也想打分就点「👥 成员」把自己加进来。
    </el-alert>

    <el-alert v-if="session.done" type="info" show-icon :closable="false" class="mb12">
      本场已结束，评分已锁定；需要补分请
      <el-button text type="primary" size="small" @click="reopenSession">重新开放</el-button>。
    </el-alert>

    <el-alert
      v-if="!session.done && members.length === 1"
      type="info"
      show-icon
      :closable="false"
      class="mb12"
    >
      本场目前只有 <b>{{ members[0] }}</b> 一人。你也要一起打分的话，点上方「👥 成员」把自己加进来，或者直接邀请朋友加入。
    </el-alert>

    <div class="wb-body" :class="{ noperson: members.length === 0 }">
      <aside class="plist">
        <el-input v-model="filterText" placeholder="搜索曲名 / 歌手 / 番剧" clearable size="small" />
        <div class="pfilters">
          <button
            v-for="f in listFilterTabs"
            :key="f.key"
            class="pfchip"
            :class="{ on: listFilter === f.key }"
            @click="listFilter = f.key"
          >
            {{ f.label }}<span class="pfcnt">{{ f.count }}</span>
          </button>
        </div>
        <el-scrollbar ref="plistScrollRef" class="plist-scroll">
          <div
            v-for="item in filteredParts"
            :key="item.part.page"
            :data-idx="item.index"
            class="pitem"
            :class="[statusOf(item.part), { active: item.index === currentIndex }]"
            @click="setIndex(item.index)"
          >
            <span class="pnum">{{ item.part.page }}</span>
            <div class="pinfo">
              <span class="ptitle">{{ item.part.parsed?.song || item.part.title }}</span>
              <span v-if="subOf(item.part)" class="psub">
                <em v-if="item.part.parsed.kind" class="pk">{{ item.part.parsed.kind }}</em>{{ subOf(item.part) }}
              </span>
            </div>
            <span class="pbadges">
              <span v-if="item.part.page === stagePage" class="onair" title="大屏正在放这首">▶</span>
              <span v-if="statusOf(item.part) === 'done'" class="ok" title="所有人都评了">✓</span>
              <span v-else-if="statusOf(item.part) === 'partial'" class="half" title="还有人没评">◐</span>
              <span v-if="item.part.skipped" class="sk">跳</span>
              <span v-if="item.part.favorites?.length" class="star">★</span>
              <span v-if="libOf(item.part.page)?.hearted" class="lb heart" title="已红心">❤</span>
              <span v-if="libOf(item.part.page)?.inPlaylist" class="lb pl" title="已在目标歌单">♪</span>
            </span>
          </div>
          <div v-if="!filteredParts.length" class="pempty">没有匹配的分 P</div>
        </el-scrollbar>
      </aside>

      <section class="main" v-if="part">
        <div class="songhead">
          <div class="sh-left">
            <h2 class="sh-song">
              <el-tag v-if="part.parsed.kind" size="small" effect="dark" class="kindtag">{{
                part.parsed.kind
              }}</el-tag>
              「{{ part.parsed.song || part.title }}」
            </h2>
            <div class="sh-meta">
              {{ part.parsed.artist || '—' }} · 《{{ part.parsed.anime || '？' }}》 ·
              {{ fmtDur(part.duration) }}
              <template v-if="liveAvg != null">
                · 当前均分 <b class="liveavg">{{ liveAvg }}</b>
              </template>
              <el-tag v-if="libOf(part.page)?.hearted" size="small" type="danger" effect="plain" class="libtag">已红心</el-tag>
              <el-tag v-if="libOf(part.page)?.inPlaylist" size="small" type="success" effect="plain" class="libtag">已在歌单</el-tag>
            </div>
          </div>
          <div class="sh-actions">
            <el-button size="small" :disabled="!session.bvid" @click="openBili" title="在同一 B 站标签页打开当前分 P">
              B站 ↗
            </el-button>
            <el-button
              v-if="session.bvid"
              size="small"
              :type="biliSyncActive ? 'success' : undefined"
              :plain="biliSyncActive"
              @click="biliSyncOpen = true"
              :title="biliSyncTooltip"
            >
              <span v-if="biliSyncActive" class="bili-dot"></span>🔗 {{ biliSyncActive ? '已联动' : '联动' }}
            </el-button>
            <el-button size="small" @click="openEdit">修正信息</el-button>
            <el-button
              v-if="!part.ncm"
              size="small"
              :loading="ncmMatching"
              @click="ncmMatch"
              title="搜索网易云曲库并关联"
            >
              🎵 关联网易云
            </el-button>
            <el-dropdown v-else trigger="click">
              <el-button size="small" type="success" plain :loading="ncmMatching || ncmPlaying">
                🎵 已关联 ▾
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item v-if="part.ncm?.id" @click="ncmOpenPage">试听 ↗（网易云网页）</el-dropdown-item>
                  <el-dropdown-item v-if="part.ncm?.id && ncmStatus?.mpv" @click="ncmPlay">
                    ▶ 本机播放（mpv）
                  </el-dropdown-item>
                  <el-dropdown-item divided @click="openVer">🔀 换版本</el-dropdown-item>
                  <el-dropdown-item @click="openLyric">📄 查看歌词</el-dropdown-item>
                  <el-dropdown-item divided @click="ncmMatch">🔄 重新匹配</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <el-button size="small" @click="toggleSkip">
              {{ part.skipped ? '取消跳过' : '跳过' }}
            </el-button>
          </div>
        </div>

        <div v-if="session.stage?.blind" class="blindbar">
          <span class="bb-state">
            <template v-if="!session.stage.revealed">
              🔒 独立评分中 · 本曲已交 {{ currentSubmitted }}/{{ members.length }}
            </template>
            <template v-else> ✅ 独立评分 · 本曲已揭晓 </template>
          </span>
          <el-button
            v-if="!session.stage.revealed"
            size="small"
            type="warning"
            @click="revealStage"
          >
            揭晓分数
          </el-button>
          <label class="bb-mask" title="开启后对未揭晓的当前曲遮罩已交分值，避免两人异地主持时被提前剧透">
            <input v-model="blindMask" type="checkbox" />
            防剧透遮罩
          </label>
        </div>

        <el-alert v-if="part.skipped" type="info" :closable="false" class="mb12">
          已标记为跳过，不会出现在榜单里（比如菜单、说明类分 P）。
        </el-alert>

          <div class="quickrow" v-if="members.length">
          <span class="qlabel">⚡ 连报</span>
          <input
            ref="quickRef"
            v-model="quickText"
            class="qin"
            :disabled="locked"
            :placeholder="quickPlaceholder"
            @keydown.enter.prevent="applyQuick"
            @keydown.tab.prevent="focusFirst"
          />
          <span class="qhint">空格分隔按人员顺序：<b>9 / 9.5</b> 分数 · <b>9*</b> 顺带收藏 · <b>--</b> 留空 · 少填=后面的人没分；回车提交到下一首，Tab 回表格</span>
        </div>

        <div class="matrix" ref="matrixRef">
          <table>
            <thead>
              <tr>
                <th></th>
                <th>
                  总分（主观总评）
                  <span class="range">{{ cfg.scoreMin }}~{{ cfg.scoreMax }}</span>
                </th>
                <th v-for="d in dims" :key="d.key">
                  <span :title="d.desc || d.name">{{ d.name }}</span>
                  <span
                    v-if="d.weight != null"
                    class="wt"
                    title="参考权重：只用来换算「维度参考分」，与总分无关"
                  >{{ d.weight }}%</span>
                </th>
                <th>收藏</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="pn in members" :key="pn">
                <td class="pname">{{ pn }}</td>
                <td>
                  <div v-if="isMasked(pn)" class="masked-cell">
                    <span class="masked-badge">✓ 已交</span>
                    <button
                      class="masked-peek"
                      title="临时查看此人分数"
                      @click="peekedPersons[pn] = true"
                    >
                      👁
                    </button>
                  </div>
                  <div v-else class="totwrap">
                    <input
                      class="sin total"
                      :value="part.scores[pn] ?? ''"
                      :disabled="locked"
                      @input="onCellInput($event, part.scores, pn)"
                      @blur="clampCell(part.scores, pn)"
                      @keydown.enter.prevent="onEnter($event)"
                      :placeholder="`${cfg.scoreMin}-${cfg.scoreMax}`"
                      inputmode="decimal"
                    />
                    <span
                      v-if="dvgOf(part, pn) != null"
                      class="dvg"
                      :class="(dvgOf(part, pn) as number) >= 0 ? 'pos' : 'neg'"
                      :title="`维度参考分 ${refOf(part, pn)}（按权重换算）。反差 = 主观总评 − 参考：正=情怀溢价，负=套路压分`"
                    >Δ{{ fmtDvg(dvgOf(part, pn) as number) }}</span>
                  </div>
                </td>
                <td v-for="d in dims" :key="d.key">
                  <input
                    class="sin"
                    :value="part.dimScores[d.key]?.[pn] ?? ''"
                    :disabled="locked"
                    @input="onCellInput($event, part.dimScores[d.key], pn)"
                    @blur="clampCell(part.dimScores[d.key], pn)"
                    @keydown.enter.prevent="onEnter($event)"
                    inputmode="decimal"
                  />
                </td>
                <td>
                  <button
                    class="favbtn"
                    :class="{ on: part.favorites.includes(pn) }"
                    :disabled="locked"
                    :title="part.favorites.includes(pn) ? '取消收藏' : '收藏'"
                    @click="toggleFav(pn)"
                  >
                    ★
                  </button>
                </td>
              </tr>
              <tr class="aprow">
                <td :colspan="2 + dims.length + 1">
                  <input
                    v-model="personInline"
                    class="apin"
                    placeholder="＋ 临时来了新朋友？输入名字，回车即加一行"
                    @keydown.enter="onPersonEnter"
                  />
                </td>
              </tr>
            </tbody>
          </table>
          <p class="hint">
            输完一个格子按<b>回车</b>跳到下一格，最后一个回车自动进入下一首；Alt + ←/→ 切歌。<br />
            总分是<b>主观总评</b>，不和维度分换算——想给情怀分、想压套路分，尽管和维度反着来，
            <b>Δ 反差</b>（总分 − 维度参考分）会被记进报告。
          </p>
        </div>

        <div class="extra">
          <el-input
            v-model="part.comment"
            :disabled="locked"
            placeholder="全场短评（可选，大家的公共印象）"
            maxlength="120"
            show-word-limit
          />
          <el-select
            v-model="part.tags"
            multiple
            filterable
            allow-create
            default-first-option
            :disabled="locked"
            placeholder="全场标签（可多选，可直接输入新标签）"
          >
            <el-option v-for="t in tagOptions" :key="t" :label="t" :value="t" />
          </el-select>
        </div>

        <el-collapse class="annot">
          <el-collapse-item name="annot">
            <template #title>
              <span class="annot-title">🪞 反差注解</span>
              <span class="annot-sub">谁给的是情怀分/套路分、为什么——逐人记录，报告里摊开看</span>
            </template>
            <div v-for="pn in members" :key="pn" class="annot-row">
              <span class="annot-name">
                {{ pn }}
                <b v-if="typeof part.scores[pn] === 'number'" class="annot-score">{{
                  part.scores[pn]
                }}</b>
                <span
                  v-if="dvgOf(part, pn) != null"
                  class="dvg"
                  :class="(dvgOf(part, pn) as number) >= 0 ? 'pos' : 'neg'"
                >Δ{{ fmtDvg(dvgOf(part, pn) as number) }}</span>
              </span>
              <el-select
                :model-value="part.personTags?.[pn] ?? []"
                multiple
                filterable
                allow-create
                default-first-option
                size="small"
                :disabled="locked"
                placeholder="个人标签，如 工业糖精 / 情怀暴击"
                class="annot-tags"
                @update:model-value="(v: string[]) => setPersonTags(pn, v)"
              >
                <el-option v-for="t in tagOptions" :key="t" :label="t" :value="t" />
              </el-select>
              <el-input
                :model-value="part.personComments?.[pn] ?? ''"
                size="small"
                :disabled="locked"
                placeholder="一句话注解（可选）"
                maxlength="80"
                class="annot-cmt"
                @update:model-value="(v: string) => setPersonComment(pn, v)"
              />
            </div>
          </el-collapse-item>
        </el-collapse>

        <div class="navrow">
          <el-button @click="prev" :disabled="currentIndex === 0">← 上一首</el-button>
          <div class="nav-mid">
            <el-button
              :type="isStageCurrent ? 'success' : 'default'"
              @click="publishCurrent"
              :title="isStageCurrent ? '大屏和手机都停在这首' : '把这首设为现场当前曲，手机自动定位、大屏同步'"
            >
              {{ isStageCurrent ? '■ 取消投影' : '📣 投影这首' }}
            </el-button>
            <label
              class="autostage-chk"
              title="开启后，点上一首/下一首/回车/快捷键切歌时自动投影到大屏和手机（点左侧列表复听不触发）"
            >
              <input v-model="autoStage" type="checkbox" />
              步进自动投影
            </label>
            <span class="pos">P{{ part.page }} / {{ session.parts.length }}</span>
          </div>
          <el-button type="primary" @click="next">下一首 →</el-button>
        </div>
      </section>
    </div>

    <el-dialog v-model="aiDlg" :title="aiLoading ? '✨ AI 锐评 · 生成中…' : '✨ AI 锐评'" width="660px" top="5vh">
      <div v-if="aiLoading" class="ai-loading">
        <span class="ai-spinner"></span>
        <span>正在通读全场数据并撰写锐评（榜单、争议、反差、标签、短评），通常 10~60 秒…</span>
      </div>
      <template v-else>
        <el-alert v-if="aiError" type="error" :title="aiError" show-icon :closable="false" />
        <div v-if="aiText" class="ai-text">{{ aiText }}</div>
        <div v-if="aiText" class="ai-meta">
          {{ aiModel }} · {{ aiAt }} · 已存为本期第 {{ aiCount }} 份锐评
        </div>
      </template>
      <template #footer>
        <el-button v-if="aiText && !aiLoading" @click="copyAi">复制全文</el-button>
        <el-button @click="aiDlg = false">关闭</el-button>
        <el-button type="primary" :loading="aiLoading" @click="genAi">
          {{ aiText ? '重新生成' : aiError ? '重试' : '生成锐评' }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editDlg" title="修正歌曲信息" width="480px">      <el-form label-width="70px">
        <el-form-item label="类型"><el-input v-model="editForm.kind" placeholder="如 先行OP / 正式ED" /></el-form-item>
        <el-form-item label="曲名"><el-input v-model="editForm.song" /></el-form-item>
        <el-form-item label="歌手"><el-input v-model="editForm.artist" /></el-form-item>
        <el-form-item label="番剧"><el-input v-model="editForm.anime" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editDlg = false">取消</el-button>
        <el-button type="primary" @click="saveEdit">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="verDlg" title="🔀 换个版本" width="600px">
      <div class="ver-search">
        <el-input
          v-model="verKeyword"
          placeholder="搜索关键词（曲名 歌手）"
          clearable
          @keydown.enter="verSearch"
        />
        <el-button :loading="verSearching" @click="verSearch">搜索</el-button>
      </div>
      <el-alert v-if="verError" :title="verError" type="error" :closable="false" class="mb12" />
      <div class="ver-list" v-loading="verSearching">
        <div
          v-for="s in verSongs"
          :key="s.encryptedId || s.id"
          class="ver-item"
          :class="{ cur: part?.ncm?.id === s.id }"
        >
          <img v-if="s.cover" :src="s.cover" class="ver-cover" loading="lazy" />
          <div class="ver-info">
            <div class="ver-name">
              {{ s.name }}
              <span v-if="s.vipFlag" class="ver-vip">VIP</span>
              <span v-if="s.payPlayFlag" class="ver-vip pay">付费</span>
            </div>
            <div class="ver-sub">{{ s.artist }}<template v-if="s.album"> · {{ s.album }}</template></div>
          </div>
          <el-button size="small" type="primary" plain :disabled="part?.ncm?.id === s.id" @click="verPick(s)">
            {{ part?.ncm?.id === s.id ? '当前' : '选它' }}
          </el-button>
        </div>
        <div v-if="!verSongs.length && !verSearching" class="ver-empty">还没有结果，换个关键词试试</div>
      </div>
    </el-dialog>

    <el-drawer v-model="lyricDlg" size="400px">
      <template #header>
        <b>📄 歌词</b>
        <span class="lyric-head-sub">网易云歌词 · 报告可选附歌词本</span>
      </template>
      <div v-if="lyricLoading" class="lyric-loading">歌词加载中…</div>
      <template v-else>
        <div class="lyric-song">「{{ part?.parsed.song || part?.title }}」 {{ part?.parsed.artist }}</div>
        <div v-if="lyricNoLyric" class="lyric-empty">网易云标注这首歌没有歌词（纯音乐）。</div>
        <div v-else-if="!lyricLines.length" class="lyric-empty">没有拿到歌词。</div>
        <div v-else class="lyric-body">
          <div v-for="(l, i) in lyricLines" :key="i" class="lyric-line">
            <span>{{ l }}</span>
            <span v-if="lyricTransLines[i]" class="lyric-tr">{{ lyricTransLines[i] }}</span>
          </div>
        </div>
      </template>
    </el-drawer>

    <el-dialog v-model="memberDlg" title="👥 本场成员" width="460px">
      <p class="member-tip">
        这一期独立的名单：打分表的列、大屏进度、漏评检查都以它为准。删掉的人历史分数仍保留，只是不再参与"还差谁"。
      </p>
      <div class="member-chips">
        <el-tag
          v-for="pn in memberDraft"
          :key="pn"
          closable
          size="large"
          :type="memberHasData(pn) ? 'success' : 'info'"
          @close="removeDraft(pn)"
          >{{ pn }}</el-tag
        >
        <span v-if="!memberDraft.length" class="member-empty">还没有成员</span>
      </div>
      <div class="member-add">
        <el-input
          v-model="memberInput"
          placeholder="输入名字，回车添加"
          style="width: 200px"
          @keydown.enter="addDraft"
        />
        <el-button @click="addDraft">添加</el-button>
        <el-button text @click="syncDraft">从设置页补齐</el-button>
      </div>
      <p v-if="memberDirty" class="member-tip">名单有改动，点「保存成员」生效。</p>
      <template #footer>
        <el-button @click="memberDlg = false">取消</el-button>
        <el-button type="primary" :loading="savingMembers" @click="saveMembers">保存成员</el-button>
      </template>
    </el-dialog>

    <el-drawer v-model="liveStatsOpen" size="460px">
      <template #header>
        <b>📊 本场实时榜单</b>
        <span class="lyric-head-sub">与报告同源 · 点击曲目可直接跳转</span>
      </template>
      <div v-if="liveStatsLoading" class="lyric-loading">统计加载中…</div>
      <template v-else-if="liveStats">
        <el-alert
          v-if="session.stage?.blind && !session.stage?.revealed"
          type="warning"
          :closable="false"
          show-icon
          class="mb12"
          title="当前处于独立评分未揭晓状态，榜单含已提交分数，注意避免剧透。"
        />
        <div class="ls-summary">
          <span>已评齐 <b>{{ liveStats.completeCount }}</b>/{{ liveStats.totalActive }}</span>
          <span>有分 <b>{{ liveStats.votedCount }}</b> 首</span>
          <span>争议线 <b>{{ liveStats.hotLine }}</b></span>
          <el-button
            size="small"
            type="primary"
            plain
            class="ls-poster-btn"
            :disabled="!liveStats.rankedTop.length"
            @click="openPosterFromDrawer"
          >
            🖼 战报长图
          </el-button>
        </div>

        <div v-if="liveStats.personStats.length" class="ls-block">
          <h4>👥 成员出手概况</h4>
          <div class="ls-persons">
            <div v-for="ps in liveStats.personStats" :key="ps.person" class="ls-pchip">
              <b>{{ ps.person }}</b>
              <span>均 {{ ps.avgGiven ?? '—' }}</span>
              <span>评 {{ ps.ratedCount }}</span>
              <span v-if="ps.favCount">★{{ ps.favCount }}</span>
            </div>
          </div>
        </div>

        <div class="ls-block">
          <h4>🏆 当前 Top {{ liveStats.rankedTop.length }}</h4>
          <div v-if="!liveStats.rankedTop.length" class="lyric-empty">还没有评分曲目</div>
          <div
            v-for="(row, idx) in liveStats.rankedTop"
            :key="row.page"
            class="ls-row"
            @click="jumpToPage(row.page)"
          >
            <span class="ls-rank" :class="{ top3: idx < 3 }">{{ idx + 1 }}</span>
            <div class="ls-info">
              <div class="ls-song">
                P{{ row.page }} 「{{ row.song }}」
                <span v-if="row.hot" class="ls-fire">🔥</span>
              </div>
              <div class="ls-sub">{{ [row.artist, row.anime].filter(Boolean).join(' · ') }}</div>
            </div>
            <div class="ls-right">
              <b class="ls-avg">{{ row.avg }}</b>
              <span v-if="row.div != null" class="dvg" :class="row.div >= 0 ? 'pos' : 'neg'">
                Δ{{ fmtDvg(row.div) }}
              </span>
            </div>
          </div>
        </div>

        <div v-if="liveStats.controversial.length" class="ls-block">
          <h4>🔥 争议焦点 Top {{ liveStats.controversial.length }}</h4>
          <div
            v-for="row in liveStats.controversial"
            :key="`hot-${row.page}`"
            class="ls-row"
            @click="jumpToPage(row.page)"
          >
            <span class="ls-rank fire">σ{{ row.std }}</span>
            <div class="ls-info">
              <div class="ls-song">P{{ row.page }} 「{{ row.song }}」</div>
              <div class="ls-sub">
                {{
                  Object.entries(row.scores)
                    .filter(([, v]) => typeof v === 'number')
                    .map(([k, v]) => `${k} ${v}`)
                    .join(' / ')
                }}
              </div>
            </div>
            <div class="ls-right">
              <b class="ls-avg">{{ row.avg }}</b>
            </div>
          </div>
        </div>
      </template>
    </el-drawer>

    <InviteDialog
      v-model="inviteOpen"
      :session="session"
      @changed="onInviteChanged"
    />

    <PosterDialog
      v-model="posterOpen"
      :session-id="sessionId"
      :before-fetch="doSave"
    />

    <BiliSyncDialog
      v-model="biliSyncOpen"
      :session-id="sessionId"
      :bvid="session.bvid || ''"
      :current-page="part?.page ?? null"
      :current-cid="part?.cid || 0"
      v-model:follow-bili="followBiliSync"
      :last-sync="biliSyncRecord"
      @synced="r => (biliSyncRecord = r)"
    />

    <!-- 悬浮面板内容：平时隐藏，开 PiP 时整个节点搬进置顶窗（只用原生控件，避免组件库弹层跨文档问题） -->
    <div ref="pipHostRef" class="pip-host">
      <div v-if="part && cfg" class="ph-wrap">
        <div class="ph-song">
          <span v-if="part.parsed.kind" class="ph-kind">{{ part.parsed.kind }}</span>
          <span class="ph-title">「{{ part.parsed.song || part.title }}」</span>
          <span class="ph-meta">
            {{ part.parsed.artist }} · 《{{ part.parsed.anime || '？' }}》
            <template v-if="liveAvg != null"> · 均 <b class="ph-avg">{{ liveAvg }}</b></template>
          </span>
        </div>
        <div class="ph-rows">
          <div v-if="dims.length" class="ph-row ph-head">
            <span class="ph-name"></span>
            <span class="ph-col strong">总分</span>
            <span v-for="d in dims" :key="d.key" class="ph-col" :title="d.desc || d.name">
              {{ d.name }}
            </span>
            <span class="ph-favslot">★</span>
          </div>
          <div v-for="pn in members" :key="pn" class="ph-row">
            <span class="ph-name">{{ pn }}</span>
            <input
              class="ph-in"
              :value="part.scores[pn] ?? ''"
              placeholder="—"
              inputmode="decimal"
              :disabled="locked"
              @input="onPipInput($event, pn)"
              @blur="pipClamp(pn)"
              @keydown.enter.prevent="pipEnter($event)"
            />
            <template v-if="dims.length">
              <input
                v-for="d in dims"
                :key="d.key"
                class="ph-in dim"
                :value="part.dimScores?.[d.key]?.[pn] ?? ''"
                placeholder="—"
                inputmode="decimal"
                :disabled="locked"
                @input="onPipDimInput($event, pn, d.key)"
                @blur="pipClampDim(pn, d.key)"
                @keydown.enter.prevent="pipEnter($event)"
              />
            </template>
            <button
              class="ph-fav"
              :class="{ on: part.favorites.includes(pn) }"
              :disabled="locked"
              title="收藏"
              @click="toggleFav(pn)"
            >
              ★
            </button>
          </div>
        </div>
        <div class="ph-foot">
          <button class="ph-btn" :disabled="currentIndex === 0" @click="pipPrev">← 上一首</button>
          <button class="ph-btn" @click="pipSkipNext">跳过 ↓</button>
          <button class="ph-btn primary" @click="pipNext">下一首 →</button>
          <span class="ph-pos">P{{ part.page }}/{{ session.parts.length }}</span>
        </div>
        <p class="ph-hint">
          回车跳下一格（总分→维度→下一人）· 维度是参考坐标，可留空 · 打分即时同步
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api, download, ApiError } from '../api'
import InviteDialog from '../components/InviteDialog.vue'
import PosterDialog from '../components/PosterDialog.vue'
import BiliSyncDialog from '../components/BiliSyncDialog.vue'
import { applySessionOps, cloneData, diffSession, sessionSnapshotsEqual } from '../session-sync'
import { subscribeSession } from '../session-events'
import { sessionConfig } from '../sessionConfig'
import type { BiliSyncRecord, Config, LiveStats, NcmSong, Part, Session, StageState } from '../types'

const route = useRoute()
const router = useRouter()
const sessionId = route.params.id as string

const session = ref<Session | null>(null)
const globalCfg = ref<Config | null>(null)
// 工作台全程使用"本期生效配置"（快照或跟随全局），不再直读全局
const cfg = computed<Config | null>(() =>
  globalCfg.value ? sessionConfig(session.value, globalCfg.value) : null
)
const currentIndex = ref(0)
const filterText = ref('')
const listFilter = ref<'all' | 'todo' | 'op' | 'ed' | 'fav'>('all')
const plistScrollRef = ref<{ $el?: HTMLElement } | null>(null)
const matrixRef = ref<HTMLElement | null>(null)
const editDlg = ref(false)
const editForm = ref({ kind: '', song: '', artist: '', anime: '' })
const autoStage = ref(
  (() => {
    try {
      return localStorage.getItem('oped-auto-stage') === '1'
    } catch {
      return false
    }
  })()
)
watch(autoStage, v => {
  try {
    localStorage.setItem('oped-auto-stage', v ? '1' : '0')
  } catch {
    /* ignore */
  }
})
const blindMask = ref(false)
const peekedPersons = ref<Record<string, boolean>>({})
const posterOpen = ref(false)
const biliSyncOpen = ref(false)
const biliSyncRecord = ref<BiliSyncRecord | null>(null)
const followBiliSync = ref(
  (() => {
    try {
      return localStorage.getItem('oped-follow-bili') !== '0'
    } catch {
      return true
    }
  })()
)
watch(followBiliSync, v => {
  try {
    localStorage.setItem('oped-follow-bili', v ? '1' : '0')
  } catch {
    /* ignore */
  }
})
const biliSyncActive = computed(() => {
  const at = biliSyncRecord.value?.at
  if (!at) return false
  return Date.now() - new Date(at).getTime() < 20 * 60 * 1000
})
const biliSyncTooltip = computed(() => {
  const r = biliSyncRecord.value
  if (r && biliSyncActive.value) {
    return `B站已联动（最近同步 P${r.page} · ${new Date(r.at).toLocaleTimeString('zh-CN')}），点击配置`
  }
  return '配置 B 站切 P 自动同步（B站自动连播下一P时，工作台/悬浮窗/大屏/手机自动切歌）'
})
let lastHandledBiliStamp = ''

function applyBiliFollow(stage: StageState | null | undefined) {
  if (!stage || stage.source !== 'bili' || typeof stage.currentPage !== 'number') return
  const s = session.value
  if (!s) return
  const targetIdx = s.parts.findIndex(p => p.page === stage.currentPage)
  const targetPart = targetIdx >= 0 ? s.parts[targetIdx] : null
  const stamp = `${stage.currentPage}@${stage.updatedAt || ''}`
  if (targetPart) {
    biliSyncRecord.value = {
      at: stage.updatedAt || new Date().toISOString(),
      sessionId: s.id,
      sessionName: s.name,
      bvid: s.bvid || '',
      page: targetPart.page,
      cid: targetPart.cid || 0,
      song: targetPart.parsed?.song || targetPart.title
    }
  }
  if (!followBiliSync.value || targetIdx < 0 || stamp === lastHandledBiliStamp) return
  lastHandledBiliStamp = stamp
  if (targetIdx === currentIndex.value) return
  // 如果光标正停在上一首输入框，温和触发 blur 让 clampCell 落盘，再安全切到新曲（diffSession 按 page 追踪，不丢上一首未保存分）
  const ae = document.activeElement
  if (ae instanceof HTMLElement && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
    ae.blur()
  }
  const pipAe = pipWin && !pipWin.closed ? pipWin.document.activeElement : null
  if (pipAe instanceof HTMLElement && (pipAe.tagName === 'INPUT' || pipAe.tagName === 'TEXTAREA')) {
    pipAe.blur()
  }
  currentIndex.value = targetIdx
}

function openPosterFromDrawer() {
  liveStatsOpen.value = false
  posterOpen.value = true
}
watch(currentIndex, () => {
  peekedPersons.value = {}
  void scrollActiveListItem()
})
watch(
  () => session.value?.stage?.revealed,
  rev => {
    if (rev) peekedPersons.value = {}
  }
)

const saveStatus = ref<'saved' | 'saving' | 'error' | 'idle'>('idle')
const savedAt = ref('')
const saveError = ref('')
const saveText = computed(() => {
  if (saveStatus.value === 'saving') return '保存中…'
  if (saveStatus.value === 'error') return `保存失败：${saveError.value}（点此重试）`
  if (saveStatus.value === 'saved') return `已保存 ${savedAt.value}`
  return '自动保存已开启'
})

/** 上次与服务器同步时的快照：自动保存只提交它和当前界面的差异 */
let base: Session | null = null
let baseRev = 0
let ready = false
let saveTimer: number | undefined
let saving: Promise<boolean> | null = null
let needsRefresh = false
let autoStageTimer: number | undefined
let eventSub: { dispose: () => void } | null = null

const locked = computed(() => Boolean(session.value?.done))
const members = computed(() => session.value?.members || [])
const stagePage = computed(() => session.value?.stage?.currentPage ?? null)
const isStageCurrent = computed(
  () => stagePage.value !== null && stagePage.value === part.value?.page
)

// ---------- 加载 ----------
onMounted(async () => {
  const [s, c] = await Promise.all([api.getSession(sessionId), api.getConfig()])
  normalize(s, sessionConfig(s, c))
  session.value = s
  globalCfg.value = c
  base = cloneData(s)
  baseRev = Number(s.rev) || 0
  const firstTodo = s.parts.findIndex(p => !p.skipped && !hasScore(p))
  currentIndex.value = firstTodo >= 0 ? firstTodo : 0
  await nextTick()
  ready = true
  void api
    .getBiliSyncStatus(sessionId)
    .then(r => {
      if (r.session) biliSyncRecord.value = r.session
    })
    .catch(() => {
      /* 忽略 */
    })
  if (route.query.invite === '1') {
    inviteOpen.value = true
    router.replace({ path: route.path, query: {} })
  }
})

function normalize(s: Session, c: Config) {
  if (!Array.isArray(s.members)) s.members = [...(c.persons || [])]
  s.stage = {
    currentPage: typeof s.stage?.currentPage === 'number' ? s.stage.currentPage : null,
    blind: Boolean(s.stage?.blind),
    revealed: Boolean(s.stage?.revealed),
    source: s.stage?.source === 'bili' ? 'bili' : 'host',
    updatedAt: s.stage?.updatedAt ?? null
  }
  for (const p of s.parts) {
    p.scores = p.scores || {}
    p.dimScores = p.dimScores || {}
    for (const d of c.dimensions) p.dimScores[d.key] = p.dimScores[d.key] || {}
    p.personTags = p.personTags || {}
    p.personComments = p.personComments || {}
    p.favorites = p.favorites || []
    p.tags = p.tags || []
    p.comment = p.comment ?? ''
    p.parsed = p.parsed || { kind: '', anime: '', song: '', artist: '' }
  }
}

// ---------- 派生 ----------
const part = computed(() => session.value?.parts[currentIndex.value] ?? null)
const dims = computed(() => (cfg.value?.dimensions || []).filter(d => d.enabled))
const votedCount = computed(
  () => (session.value?.parts || []).filter(p => !p.skipped && hasScore(p)).length
)
const totalActive = computed(
  () => (session.value?.parts || []).filter(p => !p.skipped).length
)
// 标题解析不完整的分P数：类型/番剧/曲名有空缺，或曲名仍等于原始标题
const weakParsedCount = computed(
  () =>
    (session.value?.parts || []).filter(p => {
      const t = p.parsed || { kind: '', anime: '', song: '', artist: '' }
      return !t.kind || !t.anime || !t.song || t.song === p.title
    }).length
)
const completeCount = computed(() => {
  const list = members.value
  if (!list.length) return 0
  return (session.value?.parts || []).filter(
    p => !p.skipped && list.every(m => typeof p.scores?.[m] === 'number')
  ).length
})
const liveAvg = computed(() => {
  const vals = Object.values(part.value?.scores || {}).filter(
    v => typeof v === 'number'
  ) as number[]
  if (!vals.length) return null
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100
})
const tagOptions = computed(() => {
  const set = new Set([...(cfg.value?.tags || []), ...(part.value?.tags || [])])
  return [...set]
})
const listFilterTabs = computed(() => {
  const parts = session.value?.parts || []
  const isOp = (p: Part) => /(?:^|\s|先行|正式|特殊)OP\d*$/i.test(p.parsed?.kind || '') || /OP/i.test(p.parsed?.kind || '')
  const isEd = (p: Part) => /ED/i.test(p.parsed?.kind || '')
  return [
    { key: 'all' as const, label: '全部', count: parts.length },
    {
      key: 'todo' as const,
      label: '未评齐',
      count: parts.filter(p => !p.skipped && statusOf(p) !== 'done').length
    },
    { key: 'op' as const, label: 'OP', count: parts.filter(p => !p.skipped && isOp(p)).length },
    { key: 'ed' as const, label: 'ED', count: parts.filter(p => !p.skipped && isEd(p)).length },
    {
      key: 'fav' as const,
      label: '★',
      count: parts.filter(p => !p.skipped && (p.favorites?.length || 0) > 0).length
    }
  ]
})

const filteredParts = computed(() => {
  const parts = session.value?.parts || []
  const kw = filterText.value.trim().toLowerCase()
  const list = parts.map((p, index) => ({ part: p, index }))
  return list.filter(({ part: p }) => {
    if (listFilter.value === 'todo' && (p.skipped || statusOf(p) === 'done')) return false
    if (listFilter.value === 'op' && (p.skipped || !/OP/i.test(p.parsed?.kind || ''))) return false
    if (listFilter.value === 'ed' && (p.skipped || !/ED/i.test(p.parsed?.kind || ''))) return false
    if (listFilter.value === 'fav' && (p.skipped || !(p.favorites?.length > 0))) return false
    if (!kw) return true
    const pr = p.parsed || { kind: '', anime: '', song: '', artist: '' }
    return [p.title, pr.song, pr.artist, pr.anime].join(' ').toLowerCase().includes(kw)
  })
})

const currentSubmitted = computed(() => {
  const p = part.value
  if (!p) return 0
  return members.value.filter(m => typeof p.scores?.[m] === 'number').length
})

function isMasked(pn: string): boolean {
  if (!blindMask.value) return false
  if (!session.value?.stage?.blind || session.value?.stage?.revealed) return false
  if (!part.value || part.value.page !== stagePage.value) return false
  if (peekedPersons.value[pn]) return false
  return typeof part.value.scores?.[pn] === 'number'
}

async function scrollActiveListItem() {
  await nextTick()
  const el = plistScrollRef.value?.$el?.querySelector<HTMLElement>(`.pitem[data-idx="${currentIndex.value}"]`)
  el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

function hasScore(p: Part) {
  return Object.values(p.scores || {}).some(v => typeof v === 'number')
}

// ---------- 反差：维度参考分（按权重归一化）与 主观总评 − 参考分 ----------
function refOf(p: Part, pn: string): number | null {
  const dimsAll = cfg.value?.dimensions.filter(d => d.enabled) || []
  const vals: { v: number; w: number }[] = []
  for (const d of dimsAll) {
    const v = p.dimScores?.[d.key]?.[pn]
    if (typeof v === 'number') vals.push({ v, w: d.weight && d.weight > 0 ? d.weight : 0 })
  }
  if (!vals.length) return null
  let wsum = vals.reduce((a, x) => a + x.w, 0)
  if (wsum <= 0) wsum = vals.length
  return Math.round((vals.reduce((a, x) => a + x.v * (x.w / wsum), 0)) * 100) / 100
}

function dvgOf(p: Part, pn: string): number | null {
  const s = p.scores[pn]
  const ref = refOf(p, pn)
  if (typeof s !== 'number' || ref == null) return null
  return Math.round((s - ref) * 100) / 100
}

function fmtDvg(x: number): string {
  const v = Math.round(x * 10) / 10
  return (v > 0 ? '+' : '') + v.toFixed(1)
}

function setPersonTags(pn: string, v: string[]) {
  if (!part.value) return
  part.value.personTags = part.value.personTags || {}
  part.value.personTags[pn] = v
}

function setPersonComment(pn: string, v: string) {
  if (!part.value) return
  part.value.personComments = part.value.personComments || {}
  part.value.personComments[pn] = v
}

// ---------- 内联添加参与人（临时场景不用跑去设置页） ----------
const personInline = ref('')

function onPersonEnter(e: KeyboardEvent) {
  if (e.isComposing) return // 中文输入法选词回车不触发
  e.preventDefault()
  addPersonInline()
}

async function addPersonInline() {
  const name = personInline.value.trim()
  if (!name || !session.value || locked.value) return
  if (members.value.includes(name)) {
    ElMessage.warning('已经有这个人了')
    return
  }
  try {
    const r = await api.updateSessionMeta(sessionId, { members: [...members.value, name] })
    session.value.members = r.members
    session.value.settings = r.settings || undefined
    session.value.rev = r.rev
    if (base) base.members = [...r.members]
    baseRev = r.rev
  } catch (e) {
    ElMessage.error(`保存失败：${(e as Error).message}`)
    return
  }
  personInline.value = ''
  ElMessage.success(`已加入 ${name}`)
  await nextTick()
  const inputs = matrixRef.value?.querySelectorAll<HTMLInputElement>('tbody .sin.total')
  const last = inputs?.[inputs.length - 1]
  last?.focus()
  last?.select()
}
function statusOf(p: Part) {
  if (p.skipped) return 'skip'
  const list = members.value
  if (list.length && list.every(m => typeof p.scores?.[m] === 'number')) return 'done'
  return hasScore(p) ? 'partial' : 'todo'
}

// 列表第二行：歌手 · 《作品》（类型单独做成小徽标）
function subOf(p: Part): string {
  const pr = p.parsed
  if (!pr) return ''
  return [pr.artist, pr.anime ? `《${pr.anime}》` : ''].filter(Boolean).join(' · ')
}

// ---------- 自动保存（字段级合并） ----------
watch(
  session,
  () => {
    if (!ready || locked.value) return
    scheduleSave()
  },
  { deep: true }
)

function scheduleSave() {
  saveStatus.value = 'saving'
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    void doSave()
  }, 600)
}

async function doSave(): Promise<boolean> {
  // 同一工作台一次只发一份，后续输入等上一份完成后再比较快照。
  if (saving) {
    if (!(await saving)) return false
    return doSave()
  }
  saving = saveSnapshot()
  let saved: boolean
  try {
    saved = await saving
  } finally {
    saving = null
  }
  if (saved && base && session.value && !sessionSnapshotsEqual(base, session.value)) {
    window.clearTimeout(saveTimer)
    return doSave()
  }
  if (saved && needsRefresh) {
    needsRefresh = false
    void refreshSilently()
  }
  return saved
}

async function saveSnapshot(): Promise<boolean> {
  if (!session.value) return true
  const snapshot = cloneData(session.value)
  if (!base || base.id !== snapshot.id) {
    base = snapshot
    return true
  }
  const ops = diffSession(base, snapshot)
  if (!ops.length) {
    base = snapshot
    saveStatus.value = 'saved'
    savedAt.value = new Date().toLocaleTimeString('zh-CN')
    return true
  }
  saveStatus.value = 'saving'
  saveError.value = ''
  try {
    const r = await api.patchSession(sessionId, ops, baseRev)
    base = snapshot
    baseRev = r.rev
    savedAt.value = new Date().toLocaleTimeString('zh-CN')
    if (r.conflicts?.length) {
      ElMessage.warning(
        `有 ${r.conflicts.length} 处和朋友同时改到同一格，已按你刚输入的值保存`
      )
    }
    if (!sessionSnapshotsEqual(snapshot, session.value)) {
      // 请求期间又改了几格：继续保存，别丢
      saveStatus.value = 'saving'
      scheduleSave()
    } else {
      saveStatus.value = 'saved'
    }
    return true
  } catch (e) {
    const err = e as ApiError
    if (err.code === 'SESSION_CLOSED' && session.value) session.value.done = true
    saveStatus.value = 'error'
    saveError.value = err.message
    return false
  }
}

function retrySave() {
  if (saveStatus.value !== 'error') return
  window.clearTimeout(saveTimer)
  void doSave()
}

async function leave() {
  window.clearTimeout(saveTimer)
  const ok = await doSave()
  if (!ok) {
    try {
      await ElMessageBox.confirm(
        '还有修改没有保存成功，离开会丢掉这些改动。仍要离开吗？',
        '未保存的修改',
        { type: 'warning', confirmButtonText: '仍要离开', cancelButtonText: '留下重试' }
      )
    } catch {
      return
    }
  }
  router.push('/')
}

onBeforeUnmount(() => {
  window.clearTimeout(saveTimer)
  if (session.value && base) void doSave()
  // PiP 还开着就把节点搬回来，避免组件卸载时节点留在别的文档里
  if (pipWin && !pipWin.closed && pipHostRef.value) {
    document.body.append(pipHostRef.value)
    pipHostRef.value.classList.remove('in-pip')
  }
  document.removeEventListener('keydown', globalKey)
  document.removeEventListener('focusout', onFocusOut)
  window.removeEventListener('focus', onWindowFocus)
  eventSub?.dispose()
  window.clearTimeout(autoStageTimer)
  window.clearInterval(pollTimer)
  window.clearInterval(lyricPollTimer)
})

// ---------- 打分 ----------
function onCellInput(e: Event, map: Record<string, number | undefined>, who: string) {
  const raw = (e.target as HTMLInputElement).value.trim()
  if (raw === '') {
    delete map[who]
    return
  }
  const n = Number(raw)
  if (!Number.isNaN(n)) map[who] = n
}

function clampCell(map: Record<string, number | undefined>, who: string) {
  const v = map[who]
  if (typeof v !== 'number' || Number.isNaN(v)) {
    delete map[who]
    return
  }
  const min = cfg.value?.scoreMin ?? 1
  const max = cfg.value?.scoreMax ?? 10
  // 与后端一致：最多一位小数
  map[who] = Math.min(max, Math.max(min, Math.round(v * 10) / 10))
}

function onEnter(e: KeyboardEvent) {
  const ins = Array.from(matrixRef.value?.querySelectorAll<HTMLInputElement>('.sin') ?? [])
  const idx = ins.indexOf(e.target as HTMLInputElement)
  if (idx >= 0 && idx < ins.length - 1) {
    ins[idx + 1].focus()
  } else {
    next()
  }
}

function toggleFav(pn: string) {
  if (!part.value) return
  const i = part.value.favorites.indexOf(pn)
  if (i >= 0) part.value.favorites.splice(i, 1)
  else part.value.favorites.push(pn)
}

function toggleSkip() {
  if (part.value) part.value.skipped = !part.value.skipped
}

// ---------- 导航 ----------
function scheduleAutoStage() {
  if (!autoStage.value || !part.value || part.value.skipped) return
  const targetPage = part.value.page
  if (stagePage.value === targetPage) return
  window.clearTimeout(autoStageTimer)
  autoStageTimer = window.setTimeout(async () => {
    if (!session.value || !autoStage.value) return
    if (part.value?.page !== targetPage || part.value.skipped) return
    try {
      const r = await api.setStage(sessionId, { currentPage: targetPage })
      if (session.value) session.value.stage = r.stage
      if (base) base.rev = r.rev
      baseRev = r.rev
    } catch {
      /* 静默失败：不打断切歌 */
    }
  }, 250)
}

function setIndex(i: number) {
  currentIndex.value = i
  focusFirst()
}
function prev() {
  if (currentIndex.value > 0) {
    currentIndex.value--
    focusFirst()
    scheduleAutoStage()
  }
}
function next() {
  if (session.value && currentIndex.value < session.value.parts.length - 1) {
    currentIndex.value++
    focusFirst()
    scheduleAutoStage()
  }
}
async function focusFirst() {
  await nextTick()
  const first = matrixRef.value?.querySelector<HTMLInputElement>('.sin')
  first?.focus()
  first?.select()
}
function jumpNextPending() {
  if (!session.value) return
  const parts = session.value.parts
  for (let step = 1; step <= parts.length; step++) {
    const i = (currentIndex.value + step) % parts.length
    if (!parts[i].skipped && !hasScore(parts[i])) return setIndex(i)
  }
  ElMessage.info('全部评完了！可以去生成报告了 🎉')
}

function globalKey(e: KeyboardEvent) {
  if (!e.altKey) return
  if (e.key === 'ArrowRight') next()
  else if (e.key === 'ArrowLeft') prev()
}
onMounted(() => document.addEventListener('keydown', globalKey))

// ---------- 本场成员（每期独立名单） ----------
const memberDlg = ref(false)
const memberDraft = ref<string[]>([])
const memberInput = ref('')
const savingMembers = ref(false)
const memberDirty = computed(
  () => JSON.stringify(memberDraft.value) !== JSON.stringify(members.value)
)

function openMembers() {
  memberDraft.value = [...members.value]
  memberInput.value = ''
  memberDlg.value = true
}

function addDraft() {
  const name = memberInput.value.trim().slice(0, 20)
  if (!name) return
  if (memberDraft.value.includes(name)) {
    ElMessage.warning('已经在名单里了')
    return
  }
  memberDraft.value.push(name)
  memberInput.value = ''
}

function removeDraft(pn: string) {
  memberDraft.value = memberDraft.value.filter(x => x !== pn)
}

function memberHasData(pn: string): boolean {
  return (session.value?.parts || []).some(
    p =>
      typeof p.scores?.[pn] === 'number' ||
      (p.favorites || []).includes(pn) ||
      Boolean(p.personTags?.[pn]?.length)
  )
}

function syncDraft() {
  for (const pn of cfg.value?.persons || []) {
    if (!memberDraft.value.includes(pn)) memberDraft.value.push(pn)
  }
}

async function saveMembers() {
  if (!memberDraft.value.length) {
    ElMessage.warning('至少保留一个成员')
    return
  }
  savingMembers.value = true
  try {
    const r = await api.updateSessionMeta(sessionId, { members: memberDraft.value })
    if (session.value) {
      session.value.members = [...r.members]
      session.value.rev = r.rev
    }
    if (base) {
      base.members = [...r.members]
      base.rev = r.rev
    }
    baseRev = r.rev
    memberDlg.value = false
    ElMessage.success(`本场成员已更新（${r.members.length} 人）`)
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    savingMembers.value = false
  }
}

// ---------- 邀请 / 现场控制 ----------
const inviteOpen = ref(false)

function openInvite() {
  inviteOpen.value = true
}

function onInviteChanged(patch: { pin?: string; stage?: StageState }) {
  if (!session.value) return
  if (patch.pin !== undefined) session.value.pin = patch.pin
  if (patch.stage) session.value.stage = patch.stage
}

async function revealStage() {
  if (!session.value) return
  try {
    const r = await api.setStage(sessionId, { revealed: true })
    session.value.stage = r.stage
    if (base) base.rev = r.rev
    baseRev = r.rev
    peekedPersons.value = {}
    ElMessage.success('已揭晓，大屏现在显示所有人的分数')
  } catch (e) {
    ElMessage.error((e as Error).message)
  }
}

// ---------- 实时榜单抽屉（复用后端 sessionStats） ----------
const liveStatsOpen = ref(false)
const liveStatsLoading = ref(false)
const liveStats = ref<LiveStats | null>(null)

async function openLiveStats() {
  liveStatsOpen.value = true
  liveStatsLoading.value = true
  try {
    await doSave()
    liveStats.value = await api.getSessionStats(sessionId)
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    liveStatsLoading.value = false
  }
}

function jumpToPage(page: number) {
  if (!session.value) return
  const idx = session.value.parts.findIndex(p => p.page === page)
  if (idx >= 0) {
    setIndex(idx)
    liveStatsOpen.value = false
  }
}

async function publishCurrent() {
  if (!session.value || !part.value) return
  if (!isStageCurrent.value && part.value.skipped) {
    ElMessage.warning('这首已标记为跳过，先取消跳过再投影')
    return
  }
  const page = isStageCurrent.value ? null : part.value.page
  try {
    const r = await api.setStage(sessionId, { currentPage: page })
    session.value.stage = r.stage
    if (base) base.rev = r.rev
    baseRev = r.rev
    if (page === null) ElMessage.info('已取消投影，大屏回到"下一首待评"')
    else ElMessage.success(`已投影 P${page}「${part.value.parsed.song || part.value.title}」`)
  } catch (e) {
    ElMessage.error((e as Error).message)
  }
}

async function reopenSession() {
  try {
    const r = await api.reopenSession(sessionId)
    if (session.value) {
      session.value.done = false
      session.value.rev = r.rev
    }
    if (base) base.done = false
    baseRev = r.rev
    ElMessage.success('已重新开放，可以继续改分了')
  } catch (e) {
    ElMessage.error((e as Error).message)
  }
}

async function finishParty() {
  window.clearTimeout(saveTimer)
  if (!(await doSave())) {
    ElMessage.error('还有修改未保存成功，请重试保存后再结束本场')
    return
  }
  window.clearTimeout(saveTimer)
  try {
    const r = await api.finishSession(sessionId)
    if (session.value) {
      session.value.done = true
      session.value.rev = r.rev
    }
    if (base) base.done = true
    baseRev = r.rev
    ElMessage.success(`已结束并锁定评分（${r.missingCount} 首没评齐）`)
    return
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
      const r = await api.finishSession(sessionId, true)
      if (session.value) {
        session.value.done = true
        session.value.rev = r.rev
      }
      if (base) base.done = true
      baseRev = r.rev
      ElMessage.warning('已结束并锁定，漏评记录仍保留在报告里')
    } catch (e2) {
      ElMessage.error((e2 as Error).message)
    }
  }
}

// ---------- 报分连录：一行填完整曲所有分 ----------
const quickRef = ref<HTMLInputElement | null>(null)
const quickText = ref('')
const quickPlaceholder = computed(() =>
  members.value.map((_, i) => (i === 0 ? '如 9' : '8.5')).join(' ') || ''
)

function applyQuick() {
  if (!session.value || !part.value || !cfg.value) return
  if (locked.value) {
    ElMessage.warning('本场已结束，评分已锁定')
    return
  }
  const raw = quickText.value.trim()
  if (!raw) {
    ElMessage.info('输入为空：直接回车只跳下一首，分数没动')
    next()
    focusQuick()
    return
  }
  const tokens = raw.split(/\s+/)
  const persons = members.value
  if (tokens.length > persons.length) {
    ElMessage.error(`多打了：最多 ${persons.length} 个值（${persons.join(' ')}）`)
    return
  }
  const min = cfg.value.scoreMin
  const max = cfg.value.scoreMax
  const plan: { person: string; score?: number; fav?: boolean }[] = []
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (t === '--') {
      plan.push({ person: persons[i] })
      continue
    }
    const fav = t.endsWith('*')
    const num = Number(fav ? t.slice(0, -1) : t)
    if (Number.isNaN(num) || num < min || num > max) {
      ElMessage.error(`第 ${i + 1} 个值「${t}」不是 ${min}~${max} 的分数，整行没提交`)
      return
    }
    plan.push({ person: persons[i], score: Math.round(num * 10) / 10, fav })
  }
  for (const p of plan) {
    if (p.score === undefined) delete part.value.scores[p.person]
    else part.value.scores[p.person] = p.score
    if (p.fav && !part.value.favorites.includes(p.person)) part.value.favorites.push(p.person)
  }
  quickText.value = ''
  // 跳到下一个待评曲并保持光标在连报框（现场报分节奏不断）
  const parts = session.value.parts
  for (let step = 1; step <= parts.length; step++) {
    const i = (currentIndex.value + step) % parts.length
    if (!parts[i].skipped && !hasScore(parts[i])) {
      currentIndex.value = i
      focusQuick()
      return
    }
  }
  ElMessage.success('全部评完了！可以去生成报告了 🎉')
}

function focusQuick() {
  nextTick(() => {
    quickRef.value?.focus()
    quickRef.value?.select()
  })
}

// ---------- 现场大屏 ----------
function openStage() {
  window.open(`${location.origin}${location.pathname}#/session/${sessionId}/stage`, 'oped-stage')
}

// ---------- 悬浮面板（Document Picture-in-Picture：把打分 DOM 搬进置顶窗） ----------
// 注意：PiP 窗口导航离开初始文档会被浏览器立即关闭，所以只能"搬节点+拷样式"，不能给它塞 URL
const pipHostRef = ref<HTMLElement | null>(null)
let pipWin: Window | null = null

function onPipInput(e: Event, pn: string) {
  if (!part.value) return
  onCellInput(e, part.value.scores, pn)
}

function onPipDimInput(e: Event, pn: string, dimKey: string) {
  if (!part.value) return
  const ds = (part.value.dimScores = part.value.dimScores || {})
  const map = (ds[dimKey] = ds[dimKey] || {})
  const raw = (e.target as HTMLInputElement).value.trim()
  if (raw === '') {
    delete map[pn]
    return
  }
  const n = Number(raw)
  if (!Number.isNaN(n)) map[pn] = n
}

function pipClampDim(pn: string, dimKey: string) {
  if (!part.value) return
  const map = part.value.dimScores[dimKey] || {}
  const v = map[pn]
  if (typeof v !== 'number' || Number.isNaN(v)) {
    delete map[pn]
    return
  }
  const min = cfg.value?.scoreMin ?? 1
  const max = cfg.value?.scoreMax ?? 10
  map[pn] = Math.min(max, Math.max(min, Math.round(v * 10) / 10))
}

function pipClamp(pn: string) {
  if (part.value) clampCell(part.value.scores, pn)
}

function pipEnter(e: KeyboardEvent) {
  const ins = Array.from(pipHostRef.value?.querySelectorAll<HTMLInputElement>('.ph-in') ?? [])
  const i = ins.indexOf(e.target as HTMLInputElement)
  if (i >= 0 && i < ins.length - 1) {
    ins[i + 1].focus()
  } else {
    next()
    // 下一首后把焦点拉回置顶窗的第一个输入框（next 默认聚焦主页面表格）
    nextTick(() => {
      const el = pipHostRef.value?.querySelector<HTMLInputElement>('.ph-in')
      el?.focus()
      el?.select()
    })
  }
}

function pipPrev() {
  prev()
  nextTick(() => {
    const el = pipHostRef.value?.querySelector<HTMLInputElement>('.ph-in')
    el?.focus()
    el?.select()
  })
}

function pipNext() {
  next()
  nextTick(() => {
    const el = pipHostRef.value?.querySelector<HTMLInputElement>('.ph-in')
    el?.focus()
    el?.select()
  })
}

function pipSkipNext() {
  toggleSkip()
  pipNext()
}

function copyStylesTo(pip: Window) {
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const text = Array.from(sheet.cssRules)
        .map(r => r.cssText)
        .join('')
      if (!text) continue
      const style = pip.document.createElement('style')
      style.textContent = text
      pip.document.head.appendChild(style)
    } catch {
      if (sheet.href) {
        const link = pip.document.createElement('link')
        link.rel = 'stylesheet'
        link.href = sheet.href
        pip.document.head.appendChild(link)
      }
    }
  }
  pip.document.title = '悬浮打分'
}

async function openPip() {
  const dpip = (
    window as unknown as {
      documentPictureInPicture?: { requestWindow: (o: object) => Promise<Window> }
    }
  ).documentPictureInPicture
  const popupUrl = `${location.origin}${location.pathname}#/session/${sessionId}/pip`
  if (!dpip?.requestWindow) {
    // 浏览器不支持 Document PiP：退化为普通小窗（不置顶但能用）
    window.open(popupUrl, 'oped-pip', 'width=380,height=430')
    return
  }
  if (pipWin && !pipWin.closed) {
    pipWin.focus()
    return
  }
  try {
    const w = await dpip.requestWindow({ width: 440, height: 420 })
    copyStylesTo(w)
    const host = pipHostRef.value
    if (host) {
      w.document.body.append(host)
      host.classList.add('in-pip')
    }
    w.document.body.style.cssText = 'margin:0;background:#16181d;color:#f2f3f5'
    // 用户关掉 PiP 窗：把节点搬回主页面，方便下次再开
    w.addEventListener('pagehide', () => {
      const host = pipHostRef.value
      if (host) {
        document.body.append(host)
        host.classList.remove('in-pip')
      }
      pipWin = null
    })
    pipWin = w
    await nextTick()
    w.document.querySelector<HTMLInputElement>('.ph-in')?.focus()
  } catch {
    window.open(popupUrl, 'oped-pip', 'width=380,height=430')
  }
}

// ---------- 远程写入同步（SSE 为主 + 25s 兜底轮询，保存/聚焦时置 needsRefresh 延后消费） ----------
function isInputFocused(): boolean {
  const ae = document.activeElement
  if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return true
  const pipDoc = pipWin && !pipWin.closed ? pipWin.document : null
  const pae = pipDoc?.activeElement
  return Boolean(pae && (pae.tagName === 'INPUT' || pae.tagName === 'TEXTAREA'))
}

function samePartStructure(a: Part[], b: Part[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i].page !== b[i].page || (a[i].cid || 0) !== (b[i].cid || 0)) return false
  }
  return true
}

async function refreshSilently(opts: { forceParts?: boolean } = {}) {
  if (!session.value || !cfg.value) return
  if (saveStatus.value === 'saving' || saving) {
    needsRefresh = true
    return
  }
  if (!opts.forceParts && isInputFocused()) {
    needsRefresh = true
    return
  }
  try {
    const s = await api.getSession(sessionId)
    // await 期间用户可能已开始编辑：二次校验，避免覆盖或打断输入
    if ((saveStatus.value as string) === 'saving' || saving || (!opts.forceParts && isInputFocused())) {
      needsRefresh = true
      return
    }
    // 迟到的旧响应不要盖掉刚保存的新版本
    if (Number(s.rev || 0) < baseRev) return

    const pending = base ? diffSession(base, session.value) : []
    const structureChanged = !samePartStructure(session.value.parts, s.parts)
    // 分P列表结构变化（如 sync-parts 新增/重排）：严格要求本地无未提交 diff 才替换，避免按 page 寻址的 pending 错位
    if (structureChanged && pending.length > 0) {
      needsRefresh = true
      return
    }

    const curPart = session.value.parts[currentIndex.value]
    const curCid = curPart?.cid || 0
    const curPage = curPart?.page ?? 0

    const remote = cloneData(s)
    const nextCfg = sessionConfig(remote, globalCfg.value!)
    normalize(remote, nextCfg)
    base = cloneData(remote)
    baseRev = Number(s.rev) || 0
    if (pending.length) applySessionOps(remote, pending)

    ready = false
    session.value = remote
    if (structureChanged && remote.parts.length) {
      const relocated =
        (curCid > 0 ? remote.parts.findIndex(p => p.cid === curCid) : -1)
      const byPage = relocated >= 0 ? relocated : remote.parts.findIndex(p => p.page === curPage)
      currentIndex.value = byPage >= 0 ? byPage : Math.min(currentIndex.value, remote.parts.length - 1)
    } else {
      currentIndex.value = Math.min(currentIndex.value, Math.max(0, remote.parts.length - 1))
    }
    await nextTick()
    ready = true
    applyBiliFollow(remote.stage)
    if (pending.length && saveStatus.value !== 'error') scheduleSave()
  } catch {
    /* 忽略瞬时错误 */
  }
}

function onWindowFocus() {
  void refreshSilently()
}

function onFocusOut() {
  if (!needsRefresh) return
  window.setTimeout(() => {
    if (needsRefresh && !isInputFocused() && saveStatus.value !== 'saving' && !saving) {
      needsRefresh = false
      void refreshSilently()
    }
  }, 120)
}

let pollTimer: number | undefined
onMounted(() => {
  window.addEventListener('focus', onWindowFocus)
  document.addEventListener('focusout', onFocusOut)
  eventSub = subscribeSession({
    sessionId,
    onUpdate: payload => {
      if (payload.rev <= baseRev) return
      // B站切P自动同步：先跟随切到目标曲（含悬浮窗与左侧滚动），不让输入框聚焦挡住自动切歌
      if (payload.stage?.source === 'bili') {
        applyBiliFollow(payload.stage)
      }
      // 即便正在输入，也先通过 ready 闸门无干扰同步 stage/done 元信息，完整数据待失焦或保存后拉取
      if ((saveStatus.value === 'saving' || saving || isInputFocused()) && session.value && payload.stage) {
        ready = false
        session.value.stage = { ...payload.stage }
        session.value.done = payload.done
        void nextTick().then(() => {
          ready = true
        })
        needsRefresh = true
        return
      }
      void refreshSilently()
    }
  })
  pollTimer = window.setInterval(() => {
    if (!document.hidden) void refreshSilently()
  }, 25000)
})

// ---------- AI 标题识别（正则解析的兜底，只补空/弱字段） ----------
const aiParseLoading = ref(false)

async function aiParse() {
  if (!session.value) return
  if (!(await doSave())) {
    ElMessage.warning('请先保存当前修改，再识别标题')
    return
  }
  aiParseLoading.value = true
  try {
    const r = await api.aiParseTitles(sessionId)
    await refreshSilently()
    ElMessage.success(
      r.applied > 0 ? `AI 已补全 ${r.applied} 个字段，可逐首「修正信息」复核` : '标题信息已经齐全，无需补全'
    )
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    aiParseLoading.value = false
  }
}

// ---------- 分P同步（持续更新的合集每周加歌，评分原样保留只补新分P） ----------
const syncPartsLoading = ref(false)

async function syncParts() {
  if (!session.value) return
  if (!(await doSave())) {
    ElMessage.warning('请先保存当前修改，再同步')
    return
  }
  syncPartsLoading.value = true
  try {
    const r = await api.syncParts(sessionId)
    await refreshSilently({ forceParts: true })
    if (r.added === 0 && r.updated === 0 && r.removed === 0) {
      ElMessage.success('分P列表已是最新，没有变化')
    } else {
      const bits = [`新增 ${r.added} 首`]
      if (r.updated) bits.push(`更新 ${r.updated} 首`)
      if (r.removed) bits.push(`B站已删 ${r.removed} 首（保留在期末）`)
      ElMessage.success(`${bits.join('，')}，现共 ${r.total} 首${r.enhancedNew ? '；新分P已用简介曲目单辅助解析' : ''}`)
    }
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    syncPartsLoading.value = false
  }
}

// ---------- AI 锐评（DeepSeek，按需触发） ----------
const aiDlg = ref(false)
const aiLoading = ref(false)
const aiText = ref('')
const aiModel = ref('')
const aiAt = ref('')
const aiError = ref('')
const aiCount = ref(0)

function openAi() {
  const reviews = session.value?.aiReviews || []
  if (reviews.length) {
    aiText.value = reviews[0].text
    aiModel.value = reviews[0].model
    aiAt.value = new Date(reviews[0].createdAt).toLocaleString('zh-CN')
  } else {
    aiText.value = ''
    aiModel.value = ''
    aiAt.value = ''
  }
  aiCount.value = reviews.length
  aiError.value = ''
  aiDlg.value = true
}

async function genAi() {
  aiLoading.value = true
  aiError.value = ''
  try {
    const r = await api.aiReview(sessionId)
    aiText.value = r.review.text
    aiModel.value = r.review.model
    aiAt.value = new Date(r.review.createdAt).toLocaleString('zh-CN')
    aiCount.value = r.total
    if (session.value) {
      session.value.aiReviews = [r.review, ...(session.value.aiReviews || [])].slice(0, 5)
    }
  } catch (e) {
    aiError.value = (e as Error).message
  } finally {
    aiLoading.value = false
  }
}

async function copyAi() {
  try {
    await navigator.clipboard.writeText(aiText.value)
    ElMessage.success('已复制锐评全文')
  } catch {
    ElMessage.error('复制失败，请手动选择文本')
  }
}

// ---------- 其他 ----------
function openBili() {
  if (session.value?.bvid && part.value) {
    const win = window.open(
      `https://www.bilibili.com/video/${session.value.bvid}/?p=${part.value.page}`,
      'oped-bili-player'
    )
    win?.focus()
  }
}

// ---------- 网易云音乐 ----------
const ncmStatus = ref<{ configured: boolean; loggedIn: boolean; tokenRemainingHours: number; mpv: boolean } | null>(
  null
)
const ncmMatching = ref(false)
const ncmPlaying = ref(false)
const ncmBatching = ref(false)
const ncmUnmatchedCount = computed(
  () => (session.value?.parts || []).filter(p => !p.skipped && !p.ncm).length
)

onMounted(async () => {
  try {
    ncmStatus.value = await api.ncmStatus()
  } catch {
    /* CLI 未装等情况，按钮点击时再提示 */
  }
})

async function ncmGuardReady(): Promise<boolean> {
  if (!ncmStatus.value?.loggedIn || !ncmStatus.value?.configured) {
    try {
      ncmStatus.value = await api.ncmStatus()
    } catch {
      /* ignore */
    }
  }
  if (!ncmStatus.value?.configured) {
    ElMessage.warning('网易云未配置凭证（data/ncm-auth.json 缺 appId/privateKey）')
    return false
  }
  if (!ncmStatus.value?.loggedIn) {
    ElMessage.warning('网易云登录已过期：去设置页重新扫码（二维码链接发手机打开即可）')
    return false
  }
  return true
}

async function ncmMatch() {
  if (!(await ncmGuardReady()) || !part.value) return
  ncmMatching.value = true
  try {
    const r = await api.ncmMatch(sessionId, part.value.page)
    if (part.value) part.value.ncm = r as Part['ncm']
    ElMessage.success(`已关联网易云：「${r.name}」${r.artist ? ` - ${r.artist}` : ''}`)
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    ncmMatching.value = false
  }
}

function ncmOpenPage() {
  if (part.value?.ncm?.id) {
    window.open(`https://music.163.com/#/song?id=${part.value.ncm.id}`, '_blank')
  }
}

async function ncmPlay() {
  if (!part.value?.ncm) return
  ncmPlaying.value = true
  try {
    await api.ncmPlay(sessionId, part.value.page)
    ElMessage.info(`本机播放中：「${part.value.ncm.name}」`)
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    ncmPlaying.value = false
  }
}

async function ncmBatch() {
  if (!(await ncmGuardReady()) || !session.value) return
  const targets = session.value.parts.filter(p => !p.skipped && !p.ncm)
  if (!targets.length) {
    ElMessage.info('全部分 P 都已关联过网易云')
    return
  }
  ncmBatching.value = true
  let okCount = 0
  let failCount = 0
  try {
    for (const p of targets) {
      try {
        const r = await api.ncmMatch(sessionId, p.page)
        p.ncm = r as Part['ncm']
        okCount++
      } catch {
        failCount++
      }
    }
  } finally {
    ncmBatching.value = false
  }
  const msg = `批量匹配完成：成功 ${okCount}，失败 ${failCount}`
  if (failCount) ElMessage.warning(msg)
  else ElMessage.success(msg)
}

// ---------- 远端资料库状态（已红心/已入歌单标记 + 同步前预览） ----------
const libStatus = ref<Record<number, { hearted: boolean | null; inPlaylist: boolean | null }>>({})

function libOf(page: number) {
  return libStatus.value[page]
}

async function refreshLib() {
  if (!session.value) return
  try {
    const r = await api.ncmLibrary(sessionId)
    libStatus.value = r.parts || {}
  } catch {
    /* 未登录/网络问题时静默：只是没有小标记 */
  }
}

onMounted(() => refreshLib())

/** 收藏歌确认弹窗：网易云查询接口个人权限未开放，无法远端预判，去重靠写入响应 */
async function syncPreview(kind: 'heart' | 'playlist') {
  const favs = (session.value?.parts || []).filter(
    p => !p.skipped && p.favorites?.length && p.ncm?.encryptedId
  )
  if (!favs.length) {
    ElMessage.warning('没有既★收藏、又已🎵匹配网易云的歌')
    return null
  }
  const label = kind === 'heart' ? '「喜欢的音乐」（红心）' : '目标歌单'
  const dupNote = kind === 'playlist' ? '网易云会自动去重，重复的不会重复入库' : '已红心过的会原样跳过'
  try {
    await ElMessageBox.confirm(`本期共 ${favs.length} 首收藏歌将同步到${label}，${dupNote}。开始同步？`, kind === 'heart' ? '❤ 同步红心' : '★ 同步到歌单', {
      confirmButtonText: '同步',
      cancelButtonText: '先不了',
      type: 'info'
    })
    return { favs: favs.length, already: 0 }
  } catch {
    return null
  }
}

const ncmSyncing = ref(false)
async function ncmSyncFav() {
  if (!(await ncmGuardReady()) || !session.value) return
  const preview = await syncPreview('playlist')
  if (!preview) return
  ncmSyncing.value = true
  try {
    const r = await api.ncmSyncFavorites(sessionId)
    ElMessage.success(
      `同步完成：${r.songs} 首收藏歌（来自 ${r.parts} 个分 P）加入歌单，新增 ${r.added}、重复 ${r.duplicate}`
    )
    refreshLib()
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    ncmSyncing.value = false
  }
}

const ncmHearting = ref(false)
async function ncmHeartFav() {
  if (!(await ncmGuardReady()) || !session.value) return
  const preview = await syncPreview('heart')
  if (!preview) return
  ncmHearting.value = true
  try {
    const r = await api.ncmHeartFavorites(sessionId)
    let msg = `红心同步完成：成功 ${r.hearted}/${r.songs}`
    if (r.paidSkipped) msg += `，付费歌曲跳过 ${r.paidSkipped}`
    if (r.failed.length) {
      ElMessage.warning(msg + `，失败 ${r.failed.length}`)
      console.warn('红心失败详情', r.failed)
    } else {
      ElMessage.success(msg + '，去网易云「喜欢的音乐」看看吧')
    }
    refreshLib()
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    ncmHearting.value = false
  }
}

// ---------- 撤销本期同步 ----------
const ncmUndoing = ref(false)
async function ncmUndo() {
  if (!(await ncmGuardReady()) || !session.value) return
  try {
    await ElMessageBox.confirm(
      '取消本期已同步的红心，并把本期★收藏的歌移出目标歌单。只动本期收藏的歌，账号里其他收藏不受影响。',
      '↩ 撤销本期同步',
      { confirmButtonText: '撤销', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  ncmUndoing.value = true
  try {
    const r = await api.ncmUndoSync(sessionId, true, true)
    let msg = `已撤销：取消红心 ${r.unhearted}/${r.songs}，移出歌单 ${r.removed}`
    if (r.heartFailed.length) msg += `（红心失败 ${r.heartFailed.length}，多为付费/版权限制）`
    ElMessage.success(msg)
    refreshLib()
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    ncmUndoing.value = false
  }
}

// ---------- 换版本：搜索候选手动选定 ----------
const verDlg = ref(false)
const verKeyword = ref('')
const verSearching = ref(false)
const verSongs = ref<NcmSong[]>([])
const verError = ref('')

function fallbackKeyword(p: Part): string {
  const song = String(p.parsed?.song || '').trim()
  let name = song
  if (song.includes('／')) {
    const orig = song.split('／').slice(1).join('／').trim()
    if (orig) name = orig
  }
  return `${name} ${String(p.parsed?.artist || '')}`.trim()
}

async function openVer() {
  if (!part.value) return
  verKeyword.value = part.value.ncm?.keyword || fallbackKeyword(part.value)
  verSongs.value = []
  verError.value = ''
  verDlg.value = true
  verSearch()
}

async function verSearch() {
  const kw = verKeyword.value.trim()
  if (!kw) return
  verSearching.value = true
  verError.value = ''
  try {
    const r = await api.ncmSearch(kw)
    verSongs.value = r.songs
    if (!r.songs.length) verError.value = '没有搜到结果，换个关键词'
  } catch (e) {
    verError.value = (e as Error).message
  } finally {
    verSearching.value = false
  }
}

async function verPick(s: NcmSong) {
  if (!part.value) return
  try {
    const saved = await api.ncmSetSong(sessionId, part.value.page, s as unknown as Record<string, unknown>)
    part.value.ncm = saved
    verDlg.value = false
    ElMessage.success(`已换成「${saved.name}」${saved.artist ? ` - ${saved.artist}` : ''}`)
  } catch (e) {
    ElMessage.error((e as Error).message)
  }
}

// ---------- 歌词（查看即缓存） ----------
const lyricDlg = ref(false)
const lyricLoading = ref(false)
const lyricText = ref('')
const lyricTrans = ref('')
const lyricNoLyric = ref(false)

function splitLrc(lrc: string): string[] {
  return String(lrc || '')
    .split('\n')
    .map(l => l.replace(/^\[[^\]]*\]\s*/, '').trimEnd())
    .filter(l => l.trim().length > 0)
}

const lyricLines = computed(() => splitLrc(lyricText.value))
const lyricTransLines = computed(() => splitLrc(lyricTrans.value))

async function openLyric() {
  if (!part.value?.ncm) {
    ElMessage.warning('先关联网易云，才有歌词可看')
    return
  }
  lyricDlg.value = true
  if (part.value.ncm.lyric) {
    lyricText.value = part.value.ncm.lyric.text || ''
    lyricTrans.value = part.value.ncm.lyric.trans || ''
    lyricNoLyric.value = Boolean(part.value.ncm.lyric.noLyric)
    return
  }
  lyricLoading.value = true
  lyricText.value = ''
  lyricTrans.value = ''
  lyricNoLyric.value = false
  try {
    const r = await api.ncmLyric(sessionId, part.value.page)
    lyricText.value = r.text || ''
    lyricTrans.value = r.trans || ''
    lyricNoLyric.value = Boolean(r.noLyric)
    if (part.value?.ncm) {
      part.value.ncm.lyric = { text: r.text || '', trans: r.trans || '', noLyric: r.noLyric }
    }
  } catch (e) {
    lyricDlg.value = false
    ElMessage.error((e as Error).message)
  } finally {
    lyricLoading.value = false
  }
}

// ---------- 歌词预取（报告附歌词本） ----------
const lyricPrefetching = ref(false)
let lyricPollTimer: number | undefined

async function prefetchLyrics() {
  if (!(await ncmGuardReady()) || !session.value) return
  try {
    const r = await api.ncmLyricPrefetchStart(sessionId)
    if (!r.total) {
      ElMessage.info('本期匹配的歌都已经有歌词缓存了，直接出报告即可')
      return
    }
    lyricPrefetching.value = true
    ElMessage.info(`开始预取歌词：共 ${r.total} 首，完成后报告自动附歌词本`)
    window.clearInterval(lyricPollTimer)
    lyricPollTimer = window.setInterval(async () => {
      try {
        const st = await api.ncmLyricPrefetchStatus(sessionId)
        if (!st.running) {
          window.clearInterval(lyricPollTimer)
          lyricPrefetching.value = false
          ElMessage.success(`歌词预取完成（${st.done}/${st.total}）`)
          refreshSilently()
        }
      } catch {
        window.clearInterval(lyricPollTimer)
        lyricPrefetching.value = false
      }
    }, 2000)
  } catch (e) {
    ElMessage.error((e as Error).message)
  }
}
function openEdit() {
  if (!part.value) return
  editForm.value = {
    kind: part.value.parsed.kind,
    song: part.value.parsed.song,
    artist: part.value.parsed.artist,
    anime: part.value.parsed.anime
  }
  editDlg.value = true
}
function saveEdit() {
  if (part.value) part.value.parsed = { ...editForm.value }
  editDlg.value = false
}
function preview(url: string) {
  window.open(url, '_blank')
}
function fmtDur(sec: number) {
  if (!sec) return '--:--'
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}
</script>

<style scoped>
.mb12 { margin-bottom: 12px; }
.wb-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}
.wb-head :deep(.el-button + .el-button),
.sh-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}
.wb-head :deep(.el-button),
.sh-actions :deep(.el-button) {
  border-radius: 8px;
}
.wb-title { flex: 1; min-width: 200px; }
.wb-title b { font-size: 18px; margin-right: 10px; }
.wb-sub { color: #9499a0; font-size: 13px; }
.cfgtag {
  color: #9499a0;
  border: 1px solid #e6e8ec;
  border-radius: 4px;
  padding: 0 5px;
  font-size: 11px;
  margin-left: 8px;
}
.sav.error { color: #f56c6c; }
.sav.saved { color: #67c23a; }
.sav.clickable { cursor: pointer; text-decoration: underline; }
.pbadges .onair { color: #23ade5; margin-right: 3px; }
.pbadges .half { color: #e6a23c; margin-right: 3px; }

.member-tip { color: #9499a0; font-size: 12.5px; line-height: 1.6; margin: 0 0 12px; }
.member-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 40px;
  padding: 10px;
  background: #fafbfc;
  border: 1px dashed #e4e7ed;
  border-radius: 8px;
  margin-bottom: 12px;
}
.member-empty { color: #c0c4cc; font-size: 13px; }
.member-add { display: flex; gap: 8px; flex-wrap: wrap; }
.sin:disabled,
.qin:disabled,
.ph-in:disabled {
  background: #f5f6f8;
  color: #a8abb2;
  cursor: not-allowed;
}

.wb-body {
  display: flex;
  gap: 14px;
  align-items: stretch;
}
.wb-body.noperson .plist { width: 100%; }
.wb-body.noperson .main { display: none; }

.plist {
  width: 320px;
  flex-shrink: 0;
  background: #fff;
  border-radius: 10px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: calc(100vh - 190px);
  min-height: 420px;
}
.plist-scroll { flex: 1; }
.pitem {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 13.5px;
  border: 1px solid transparent;
}
.pitem:hover { background: #f7f8fa; }
.pitem.active {
  background: #fff0f4;
  border-color: #ffd6e2;
}
.pnum {
  color: #9499a0;
  font-variant-numeric: tabular-nums;
  width: 26px;
  text-align: right;
  flex-shrink: 0;
  line-height: 19px;
}
.pinfo {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.ptitle {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.psub {
  color: #9499a0;
  font-size: 11.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 15px;
}
.pk {
  font-style: normal;
  color: #fb7299;
  background: #fff0f4;
  border: 1px solid #ffe3ec;
  border-radius: 4px;
  padding: 0 4px;
  margin-right: 5px;
  font-size: 10.5px;
  line-height: 14px;
  display: inline-block;
  vertical-align: 1px;
}
.pitem.done .ptitle { color: #61666d; }
.pitem.skip { opacity: 0.45; }
.pbadges { flex-shrink: 0; font-size: 12px; }
.pbadges .ok { color: #67c23a; margin-right: 3px; }
.pbadges .sk { color: #9499a0; margin-right: 3px; }
.pbadges .star { color: #f7a35c; }
.pempty { color: #9499a0; text-align: center; padding: 20px 0; font-size: 13px; }

.main {
  flex: 1;
  min-width: 0;
  background: #fff;
  border-radius: 10px;
  padding: 18px 20px;
}
.songhead {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  margin-bottom: 14px;
  flex-wrap: wrap;
}
.sh-song {
  margin: 0 0 6px;
  font-size: 20px;
  line-height: 1.4;
  word-break: break-all;
}
.kindtag { margin-right: 6px; vertical-align: 2px; }
.sh-meta { color: #61666d; font-size: 14px; }
.liveavg { color: #fb7299; font-size: 15px; }
.sh-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: 100%;
}

.matrix table {
  width: 100%;
  border-collapse: collapse;
}
.matrix th {
  text-align: left;
  color: #9499a0;
  font-weight: 500;
  font-size: 13px;
  padding: 6px 8px;
  border-bottom: 2px solid #e6e8ec;
  white-space: nowrap;
}
.matrix td {
  padding: 7px 8px;
  border-bottom: 1px solid #f0f1f3;
}
.pname { font-weight: 600; white-space: nowrap; }
.range { color: #c9ccd0; font-size: 12px; }
.wt { color: #c9ccd0; font-size: 11px; margin-left: 3px; }
.totwrap { display: flex; align-items: center; }
.dvg {
  font-size: 11px;
  font-weight: 600;
  border-radius: 4px;
  padding: 1px 5px;
  margin-left: 6px;
  white-space: nowrap;
}
.dvg.pos { color: #c24545; background: #fdeeee; }
.dvg.neg { color: #2a6fb8; background: #eaf3fc; }
.sin {
  width: 76px;
  height: 34px;
  border: 1px solid #dcdfe6;
  border-radius: 8px;
  padding: 0 10px;
  font-size: 16px;
  font-variant-numeric: tabular-nums;
  outline: none;
  transition: border-color 0.15s;
}
.sin:focus { border-color: #fb7299; box-shadow: 0 0 0 2px #fff0f4; }
.sin.total { font-weight: 700; width: 92px; }
.favbtn {
  border: none;
  background: none;
  font-size: 21px;
  color: #d5d8db;
  cursor: pointer;
  padding: 0 6px;
  transition: color 0.15s, transform 0.1s;
}
.favbtn:hover { transform: scale(1.15); }
.favbtn.on { color: #f7a35c; }
.aprow td { padding: 6px 8px 2px; }
.apin {
  width: 100%;
  height: 30px;
  border: 1px dashed #dcdfe6;
  border-radius: 8px;
  padding: 0 10px;
  font-size: 13px;
  color: #61666d;
  outline: none;
  background: #fafbfc;
}
.apin:focus {
  border-color: #fb7299;
  border-style: solid;
  background: #fff;
}
.ap-alert {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.ap-alert .apin {
  width: 180px;
  background: #fff;
}
.hint { color: #9499a0; font-size: 12.5px; margin: 10px 0 0; }

.quickrow {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
  padding: 8px 10px;
  background: #fffaf3;
  border: 1px solid #ffe9c8;
  border-radius: 10px;
  flex-wrap: wrap;
}
.qlabel { font-weight: 700; color: #e6a23c; white-space: nowrap; font-size: 13.5px; }
.qin {
  flex: 1;
  min-width: 200px;
  height: 34px;
  border: 1px solid #e6d9bd;
  border-radius: 8px;
  padding: 0 10px;
  font-size: 16px;
  font-variant-numeric: tabular-nums;
  outline: none;
  background: #fff;
}
.qin:focus { border-color: #e6a23c; box-shadow: 0 0 0 2px #fdf3e3; }
.qhint { color: #b0a489; font-size: 12px; }

.libtag { margin-left: 6px; vertical-align: 1px; }
.lb { margin-left: 3px; font-size: 11px; }
.lb.heart { color: #f56c6c; }
.lb.pl { color: #67c23a; }

.ver-search { display: flex; gap: 8px; margin-bottom: 12px; }
.ver-list { min-height: 120px; display: flex; flex-direction: column; gap: 6px; }
.ver-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid #ebeef5;
  border-radius: 10px;
}
.ver-item.cur { border-color: #fb7299; background: #fff0f4; }
.ver-cover { width: 42px; height: 42px; border-radius: 8px; object-fit: cover; flex-shrink: 0; }
.ver-info { flex: 1; min-width: 0; }
.ver-name { font-weight: 600; font-size: 14px; }
.ver-sub { color: #9499a0; font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ver-vip {
  font-size: 10.5px;
  color: #e6a23c;
  border: 1px solid #ecd9b0;
  background: #fdf6ec;
  border-radius: 4px;
  padding: 0 4px;
  margin-left: 4px;
  vertical-align: 1px;
}
.ver-vip.pay { color: #f56c6c; border-color: #f3d1d1; background: #fef0f0; }
.ver-empty { color: #9499a0; text-align: center; padding: 24px 0; font-size: 13px; }

.lyric-head-sub { color: #9499a0; font-size: 12px; margin-left: 10px; font-weight: 400; }
.lyric-loading { color: #9499a0; padding: 20px 0; }
.lyric-song { color: #61666d; font-size: 13.5px; margin-bottom: 12px; }
.lyric-empty { color: #9499a0; padding: 20px 0; }
.lyric-body { line-height: 1.7; }
.lyric-line { margin-bottom: 10px; }
.lyric-line span { display: block; }
.lyric-tr { color: #9499a0; font-size: 12.5px; margin-top: 2px; }

/* ---------- 悬浮面板搬运节点（PiP） ---------- */
.pip-host { display: none; }
.pip-host.in-pip { display: block; }
.ph-wrap { display: flex; flex-direction: column; gap: 10px; padding: 12px 14px; }
.ph-song { line-height: 1.5; }
.ph-kind {
  font-size: 11px;
  color: #fb7299;
  border: 1px solid #fb7299;
  border-radius: 4px;
  padding: 0 4px;
  margin-right: 5px;
  vertical-align: 1px;
}
.ph-title { font-size: 16px; font-weight: 700; word-break: break-all; }
.ph-meta { display: block; color: #8a919e; font-size: 12px; margin-top: 2px; }
.ph-rows { display: flex; flex-direction: column; gap: 6px; }
.ph-row { display: flex; align-items: center; gap: 5px; }
.ph-row.ph-head { margin-bottom: -2px; }
.ph-name {
  width: 72px;
  flex-shrink: 0;
  font-size: 13.5px;
  text-align: right;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ph-col {
  width: 50px;
  flex-shrink: 0;
  text-align: center;
  color: #8a919e;
  font-size: 10.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ph-col.strong { color: #fb7299; font-weight: 600; }
.ph-favslot { width: 26px; text-align: center; color: #4a5264; font-size: 12px; flex-shrink: 0; }
.ph-in {
  width: 50px;
  flex-shrink: 0;
  height: 33px;
  border: 1px solid #3a4152;
  border-radius: 8px;
  background: #1d212b;
  color: #f2f3f5;
  font-size: 15px;
  text-align: center;
  outline: none;
  -moz-appearance: textfield;
  appearance: textfield;
}
.ph-in::-webkit-outer-spin-button,
.ph-in::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.ph-in:focus { border-color: #fb7299; }
.ph-in.dim { color: #b9c1cf; border-color: #2e3442; }
.ph-in.dim:focus { border-color: #5a81b4; }
.ph-fav { border: none; background: none; font-size: 20px; color: #4a5264; cursor: pointer; padding: 0 3px; flex-shrink: 0; }
.ph-fav.on { color: #ffa940; }
.ph-foot { display: flex; align-items: center; gap: 9px; margin-top: 2px; }
.ph-btn {
  height: 32px;
  padding: 0 13px;
  border-radius: 8px;
  border: 1px solid #3a4152;
  background: #1d212b;
  color: #cfd4de;
  font-size: 13px;
  cursor: pointer;
}
.ph-btn.primary { background: #fb7299; border-color: #fb7299; color: #fff; font-weight: 600; }
.ph-pos { margin-left: auto; color: #8a919e; font-size: 13px; font-variant-numeric: tabular-nums; }
.ph-hint { margin: 0; color: #5a6275; font-size: 11px; line-height: 1.5; }

.extra { margin-top: 16px; display: flex; flex-direction: column; gap: 10px; }

.annot { margin-top: 4px; border-top: none; }
.annot :deep(.el-collapse-item__header) { height: 40px; }
.annot-title { font-weight: 600; font-size: 14px; }
.annot-sub { color: #9499a0; font-size: 12px; margin-left: 10px; }
.annot-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 5px 0;
}
.annot-name {
  width: 130px;
  flex-shrink: 0;
  font-weight: 600;
  font-size: 13.5px;
  white-space: nowrap;
}
.annot-score { color: #fb7299; margin-left: 4px; }
.annot-tags { width: 300px; }
.annot-cmt { flex: 1; min-width: 180px; }

.navrow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 18px;
}
.pos { color: #9499a0; font-size: 13px; font-variant-numeric: tabular-nums; }

.ai-loading {
  display: flex;
  align-items: center;
  gap: 12px;
  color: #9499a0;
  font-size: 13.5px;
  padding: 26px 0;
}
.ai-spinner {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 50%;
  border: 3px solid #ffe3ec;
  border-top-color: #fb7299;
  animation: ai-spin 0.9s linear infinite;
}
@keyframes ai-spin {
  to { transform: rotate(360deg); }
}
.ai-text {
  white-space: pre-wrap;
  line-height: 1.85;
  font-size: 14px;
  color: #30333a;
  max-height: 56vh;
  overflow-y: auto;
}
.ai-meta {
  margin-top: 10px;
  color: #9499a0;
  font-size: 12px;
}
.weak-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.pfilters {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.pfchip {
  border: 1px solid #e6e8ec;
  background: #fafbfc;
  color: #61666d;
  border-radius: 12px;
  padding: 2px 8px;
  font-size: 11.5px;
  cursor: pointer;
}
.pfchip .pfcnt {
  margin-left: 3px;
  opacity: 0.7;
  font-variant-numeric: tabular-nums;
}
.pfchip.on {
  background: #fff0f4;
  border-color: #ffd6e2;
  color: #fb7299;
  font-weight: 600;
}
.blindbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 8px 12px;
  margin-bottom: 12px;
  background: #fff7f0;
  border: 1px solid #ffe2c8;
  border-radius: 10px;
  font-size: 13px;
  color: #7a5a32;
}
.bb-state {
  font-weight: 600;
}
.bb-mask {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #61666d;
  font-size: 12.5px;
  cursor: pointer;
  user-select: none;
}
.masked-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.masked-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 92px;
  height: 34px;
  border-radius: 8px;
  background: #fff5f8;
  border: 1px dashed #ffd6e2;
  color: #c23966;
  font-size: 13px;
  font-weight: 600;
}
.masked-peek {
  border: none;
  background: none;
  cursor: pointer;
  font-size: 15px;
  opacity: 0.65;
  padding: 2px 4px;
}
.masked-peek:hover {
  opacity: 1;
}
.nav-mid {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.autostage-chk {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  color: #61666d;
  cursor: pointer;
  user-select: none;
}
.ph-avg {
  color: #fb7299;
}
.ls-summary {
  display: flex;
  gap: 14px;
  flex-wrap: wrap;
  padding: 10px 12px;
  background: #f7f8fa;
  border-radius: 10px;
  font-size: 13px;
  color: #61666d;
  margin-bottom: 14px;
}
.ls-summary b {
  color: #fb7299;
}
.ls-block {
  margin-bottom: 16px;
}
.ls-block h4 {
  margin: 0 0 8px;
  font-size: 14px;
  color: #18191c;
}
.ls-persons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.ls-pchip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: #fafbfc;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  font-size: 12.5px;
  color: #61666d;
}
.ls-pchip b {
  color: #18191c;
}
.ls-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 8px;
  border-radius: 8px;
  cursor: pointer;
  border-bottom: 1px solid #f2f3f5;
}
.ls-row:hover {
  background: #fff4f8;
}
.ls-rank {
  width: 34px;
  text-align: center;
  font-weight: 700;
  color: #9499a0;
  font-size: 13px;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}
.ls-rank.top3 {
  color: #fb7299;
}
.ls-rank.fire {
  color: #e25822;
  font-size: 12px;
}
.ls-info {
  flex: 1;
  min-width: 0;
}
.ls-song {
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ls-sub {
  font-size: 12px;
  color: #9499a0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ls-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.ls-avg {
  color: #fb7299;
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}
.ls-fire {
  margin-left: 4px;
}
.ls-poster-btn {
  margin-left: auto;
}
.bili-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #22c55e;
  margin-right: 5px;
  vertical-align: middle;
}
</style>

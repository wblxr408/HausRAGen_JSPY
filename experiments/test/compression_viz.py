"""
HausRAGen — 单独高质量图表
聚焦核心：PY 核心算法 × 三压缩 Pass
JS 胶水层作为底色对照
"""

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.patches import Wedge
from matplotlib.colors import LinearSegmentedColormap
import numpy as np
import os

# ─── 配色 ──────────────────────────────────────────────────────
M = {
    'bg':        '#F7F5F0',
    'text':      '#3D4A52',
    'text_sub':  '#7A8B99',
    'grid':      '#E2E8EC',

    # PY 核心算法 — 薄荷绿系（主色）
    'algo_main':  '#7BA37B',   # 深薄荷（核心算法主色）
    'algo2':      '#A3C0A3',
    'algo3':      '#B8CDBA',
    'algo4':      '#C8D9C0',

    # JS 胶水层 — 蓝灰系（对照色）
    'glue':       '#8AAFC0',
    'glue2':      '#A8C4D4',
    'glue3':      '#C0D4E0',

    # 三压缩 Pass
    'pass1':     '#B39BB0',   # 灰紫 — 语法剪枝
    'pass2':     '#C5B5CC',   # 淡紫 — 声明重构
    'pass3':     '#7EB8C8',   # 清青 — 结构压缩（≠ glue #8AAFC0，分层更清晰）
    'pass_ter':  '#B0A090',   # 棕灰 — Terser

    'bar_bg':    '#ECEEF0',
    'pass_good': '#8DAE8D',
    'pass_fail': '#C5B5CC',
}

plt.rcParams.update({
    'figure.facecolor': M['bg'],
    'axes.facecolor':   M['bg'],
    'axes.edgecolor':   M['grid'],
    'grid.color':       M['grid'],
    'text.color':       M['text'],
    'font.family':     ['DejaVu Sans', 'SimHei', 'sans-serif'],
    'figure.dpi':      150,
})


# ═══════════════════════════════════════════════════════════════
# 数据：8 个样本，JS=胶水层 / PY=核心算法
# ═══════════════════════════════════════════════════════════════
#  (名称, 角色,  原始,  P1,  P2,  P3, Terser, 功能标签)
SAMPLES = [
    # ── JS 胶水层 ──
    ('传感器轮询', 'JS胶水层', 106, 85, 85, 77, 65,  '设备通信'),
    ('规则引擎',   'JS胶水层', 115, 94, 94, 85, 74,  '业务派发'),
    ('动作执行',   'JS胶水层', 159,131,131,120,106, '指令下发'),
    ('RAG检索',    'JS胶水层', 126,103,103, 99, 71,  '服务调用'),
    # ── PY 核心算法 ──
    ('语义检索',   'PY核心算法',122, 91, 91, 91, None, '向量匹配'),
    ('压缩管道',   'PY核心算法',178,131,131,131,None, '三Pass串联'),
    ('TAP执行',    'PY核心算法',171,132,132,122,None, '场景调度'),
    ('SVG解析',   'PY核心算法',207,157,157,157,None, '结构解析'),
]

PY_SAMPLES = [s for s in SAMPLES if s[1] == 'PY核心算法']
JS_SAMPLES = [s for s in SAMPLES if s[1] == 'JS胶水层']

# 颜色映射
ROLE_COLOR = {'PY核心算法': M['algo_main'], 'JS胶水层': M['glue']}
PY_PALETTE  = [M['algo_main'], M['algo2'], M['algo3'], M['algo4']]
JS_PALETTE  = [M['glue'], M['glue2'], M['glue3'], '#A8B8C0']
# 外环：同一 Pass 在 JS/PY 用不同色调区分（都带各自角色的底色特征）
M['pass_js1']   = '#B39BB0'
M['pass_js2']   = '#C5B5CC'
M['pass_py1']   = '#A8C0A0'
M['pass_py2']   = '#B8D0B0'
M['pass_ter']   = '#B0A090'


# ═══════════════════════════════════════════════════════════════
# 工具
# ═══════════════════════════════════════════════════════════════
def metrics5(s):
    """返回 5 个指标：Pass1去除率/2/3、Terser优势、总节省率"""
    p1  = (s[2]-s[3])/s[2]*100
    p2  = (s[3]-s[4])/s[3]*100
    p3  = (s[4]-s[5])/s[4]*100
    t   = ((s[5]-s[6])/s[5]*100) if s[6] is not None else np.nan
    tot = (s[2]-s[5])/s[2]*100
    return [p1, p2, p3, t, tot]

def pass_savings(s_list):
    """各 Pass 节省的 token 数列表"""
    return [
        sum(s[2]-s[3] for s in s_list),
        sum(s[3]-s[4] for s in s_list),
        sum(s[4]-s[5] for s in s_list),
    ]

def save(fig, name):
    out = os.path.join(os.path.dirname(__file__), 'reports', name)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    fig.savefig(out, dpi=180, bbox_inches='tight', facecolor=M['bg'])
    plt.close(fig)
    print(f'  [OK] {name} -> {out}')


# ═══════════════════════════════════════════════════════════════
# Chart 1: 旭日图 — 角色(内环) × Pass贡献(外环)
# ═══════════════════════════════════════════════════════════════
def chart_sunburst():
    """
    内环：JS胶水层 / PY核心算法（按 token 总数加权）
    外环：仅在各自角色扇区内，按各阶段节省 token 比例细分（不再误用整圆 360°）
    外环用 Wedge(..., width=) 画真正圆环，避免「挖洞」把内环涂成底色导致颜色全糊。
    """
    py_tot = sum(s[2] for s in PY_SAMPLES)
    js_tot = sum(s[2] for s in JS_SAMPLES)
    grand  = py_tot + js_tot

    py_frac = py_tot / grand
    js_frac = js_tot / grand

    js_s = pass_savings(JS_SAMPLES)
    py_s = pass_savings(PY_SAMPLES)
    js_ter = sum(s[5] - s[6] for s in JS_SAMPLES if s[6])

    # 外环各段权重（token 节省量）；Pass2 常为 0，用极小占位角便于图例对应
    eps = 0.02
    js_weights = [js_s[0], max(js_s[1], eps), js_s[2], js_ter]
    py_weights = [py_s[0], max(py_s[1], eps), py_s[2]]

    js_span_deg = js_frac * 360.0
    py_span_deg = py_frac * 360.0

    fig, ax = plt.subplots(figsize=(11, 11))
    fig.patch.set_facecolor(M['bg'])
    ax.set_facecolor(M['bg'])
    ax.set_xlim(-1.45, 1.45); ax.set_ylim(-1.45, 1.45)
    ax.set_aspect('equal'); ax.axis('off')
    ax.set_title('旭日图 — 角色 × 压缩Pass 层级分解', fontsize=15,
                 fontweight='bold', color=M['text'], pad=22)

    R1, R2, R3 = 0.38, 0.62, 0.94
    ring_w = R3 - R2

    def wedge_inner(r, t1, t2, fc, lw=1.8, alpha=1.0):
        ax.add_patch(Wedge((0, 0), r, t1, t2, facecolor=fc, edgecolor='white',
                           linewidth=lw, alpha=alpha))

    def wedge_annulus(t1, t2, fc, lw=1.2, alpha=0.92):
        ax.add_patch(Wedge((0, 0), R3, t1, t2, width=ring_w, facecolor=fc,
                           edgecolor='white', linewidth=lw, alpha=alpha))

    def arc_lbl(t1, t2, r_mid, lbl, min_deg=4.0):
        span = abs(t2 - t1)
        if span < min_deg:
            return
        mid = (t1 + t2) / 2
        lx = r_mid * np.cos(np.radians(mid))
        ly = r_mid * np.sin(np.radians(mid))
        rot = mid - 90
        if rot > 90:
            rot -= 180
        if rot < -90:
            rot += 180
        ax.text(lx, ly, lbl, ha='center', va='center', fontsize=7.5,
                color='white', fontweight='bold', rotation=rot, rotation_mode='anchor')

    # ── 内环：角色（实心扇形，不再被外环挖洞覆盖）──
    t_js0, t_js1 = 90.0, 90.0 - js_span_deg
    t_py0, t_py1 = t_js1, t_js1 - py_span_deg
    # Wedge 沿 CCW 从 theta1→theta2；顺时针细分时须 theta1<theta2（数值上 end<cur）
    wedge_inner(R1, t_js1, t_js0, ROLE_COLOR['JS胶水层'])
    wedge_inner(R1, t_py1, t_py0, ROLE_COLOR['PY核心算法'])

    ax.text(R1 * 0.55 * np.cos(np.radians((t_js0 + t_js1) / 2)),
            R1 * 0.55 * np.sin(np.radians((t_js0 + t_js1) / 2)),
            'JS\n胶水层', ha='center', va='center', fontsize=11,
            fontweight='bold', color='white')
    ax.text(R1 * 0.55 * np.cos(np.radians((t_py0 + t_py1) / 2)),
            R1 * 0.55 * np.sin(np.radians((t_py0 + t_py1) / 2)),
            'PY\n核心算法', ha='center', va='center', fontsize=11,
            fontweight='bold', color='white')

    # 外环颜色：JS 与 PY 强对比（避免整圈绿）
    js_colors = ['#8E6B9E', '#C9A0DC', '#4A90A4', '#D4A574']  # 紫 / 浅紫 / 青蓝 / 琥珀
    js_labels = ['Pass1', 'Pass2*', 'Pass3', 'Terser']
    py_colors = ['#5A9A5A', '#8BC48B', '#2D6A4F']  # 绿系三档，与内环 PY 同系可辨
    py_labels = ['Pass1', 'Pass2*', 'Pass3']

    # ── JS 外环（仅占 JS 扇区）──
    wsum_js = sum(js_weights)
    cur = t_js0
    r_mid = (R2 + R3) / 2
    for w, color, lbl in zip(js_weights, js_colors, js_labels):
        span = (w / wsum_js) * js_span_deg if wsum_js > 0 else 0
        end = cur - span
        wedge_annulus(end, cur, color)
        arc_lbl(end, cur, r_mid, lbl)
        cur = end

    # ── PY 外环（仅占 PY 扇区）──
    wsum_py = sum(py_weights)
    cur = t_py0
    for w, color, lbl in zip(py_weights, py_colors, py_labels):
        span = (w / wsum_py) * py_span_deg if wsum_py > 0 else 0
        end = cur - span
        wedge_annulus(end, cur, color)
        arc_lbl(end, cur, r_mid, lbl)
        cur = end

    # ── 中心 ──
    ax.text(0, 0, f'{grand}\n原始Token', ha='center', va='center',
            fontsize=11, color=M['text_sub'], fontweight='bold')

    # ── 图例（与外环实际颜色一致）──
    role_p = [
        mpatches.Patch(color=ROLE_COLOR['PY核心算法'], label='PY 核心算法（内环）'),
        mpatches.Patch(color=ROLE_COLOR['JS胶水层'],   label='JS 胶水层（内环）'),
    ]
    pass_p = [
        mpatches.Patch(color=js_colors[0], label='Pass1 语法剪枝（JS 外环）'),
        mpatches.Patch(color=js_colors[1], label='Pass2 声明重构（JS，*样本≈0）'),
        mpatches.Patch(color=js_colors[2], label='Pass3 结构压缩（JS 外环）'),
        mpatches.Patch(color=js_colors[3], label='Terser（JS 外环）'),
        mpatches.Patch(color=py_colors[0], label='Pass1 语法剪枝（PY 外环）'),
        mpatches.Patch(color=py_colors[1], label='Pass2 声明重构（PY，*样本≈0）'),
        mpatches.Patch(color=py_colors[2], label='Pass3 结构压缩（PY 外环）'),
    ]
    leg1 = ax.legend(handles=role_p, loc='lower left', title='角色（内环）',
                     title_fontsize=10, framealpha=0.92, edgecolor=M['grid'],
                     fontsize=9, bbox_to_anchor=(0.0, 0.0))
    ax.add_artist(leg1)
    leg2 = ax.legend(handles=pass_p, loc='lower right', title='阶段（外环）',
                     title_fontsize=10, framealpha=0.92, edgecolor=M['grid'],
                     fontsize=8.5, bbox_to_anchor=(1.0, 0.0))
    save(fig, 'chart1_sunburst.png')


# ═══════════════════════════════════════════════════════════════
# Chart 2: 雷达图 — PY核心算法 × Pass压缩效能
# ═══════════════════════════════════════════════════════════════
def chart_radar():
    """
    四条雷达线 = 4 个 PY 核心算法样本
    维度：Pass1去除率 / Pass2贡献率 / Pass3压缩率 / 总节省率 / 语法保留度 / 压缩综合效率
    JS 胶水层作为灰色背景参考
    """
    # PY 各维度
    def py_dims(s):
        p1  = (s[2]-s[3])/s[2]
        p2  = (s[3]-s[4])/s[3]
        p3  = (s[4]-s[5])/s[4]
        sv  = (s[2]-s[5])/s[2]
        syn = max(0, 1 - (s[2]-s[5])/s[2]*0.3)   # 语法保留度（简化）
        eff = (p1+p2+p3)/3
        return [p1, p2, p3, sv, syn, eff]

    py_vals = [py_dims(s) for s in PY_SAMPLES]
    py_names = [s[0] for s in PY_SAMPLES]

    # JS 平均（参考背景）
    def js_avg_dim(i):
        vals = [(s[2]-s[3])/s[2] if i==0 else
                (s[3]-s[4])/s[3] if i==1 else
                (s[4]-s[5])/s[4] if i==2 else
                (s[2]-s[5])/s[2] for s in JS_SAMPLES]
        return np.mean(vals)

    categories = ['Pass1\n去除率', 'Pass2\n贡献率', 'Pass3\n压缩率',
                  '总节省率', '语法\n保留度', '综合\n效率']
    N = len(categories)
    angles = np.linspace(0, 2*np.pi, N, endpoint=False).tolist()
    angles_closed = angles + [angles[0]]

    def norm_all(rows):
        cols = list(zip(*rows))
        mx, mn = [max(c) for c in cols], [min(c) for c in cols]
        rng = [mx[i]-mn[i] or 1 for i in range(len(mx))]
        return [[0.15 + 0.85*(v-mn[i])/rng[i] for i,v in enumerate(row)] + [0.15 + 0.85*(row[0]-mn[0])/rng[0]]
                 for row in rows]

    py_n = norm_all(py_vals)

    fig, ax = plt.subplots(figsize=(10, 10), subplot_kw={'polar': True})
    fig.patch.set_facecolor(M['bg']); ax.set_facecolor(M['bg'])

    for r in [0.25, 0.5, 0.75, 1.0]:
        ax.plot(np.linspace(0, 2*np.pi, 300), [r]*300, color=M['grid'], linewidth=0.7, zorder=1)

    # JS 参考背景（淡灰）
    js_avg = [js_avg_dim(i) for i in range(4)] + [0.2, 0.2]
    js_n = [0.15 + 0.85*v/max(js_avg) for v in js_avg]
    js_n += [js_n[0]]
    ax.fill(angles_closed, js_n, color='#C8D4DC', alpha=0.22, zorder=2)
    ax.plot(angles_closed, js_n, color='#A8B8C0', linewidth=1.5,
            linestyle='--', marker='', zorder=2)

    # PY 四条线
    for i, (nv, name, c) in enumerate(zip(py_n, py_names, PY_PALETTE)):
        ax.fill(angles_closed, nv, color=c, alpha=0.14, zorder=3+i)
        ax.plot(angles_closed, nv, color=c, linewidth=2.2,
                marker=['o','s','^','D'][i], markersize=8,
                markerfacecolor='white', markeredgecolor=c,
                markeredgewidth=1.5, zorder=5, label=name)

    ax.set_xticks(angles)
    ax.set_xticklabels(categories, fontsize=11, color=M['text'], fontweight='bold')
    ax.set_yticks([0.25, 0.5, 0.75, 1.0])
    ax.set_yticklabels(['25%','50%','75%','100%'], fontsize=8)
    ax.set_ylim(0, 1.1)
    ax.grid(color=M['grid'], linewidth=0.8, zorder=1)
    ax.spines['polar'].set_color(M['grid'])

    ax.legend(loc='lower right', framealpha=0.92, edgecolor=M['grid'],
              fontsize=10, bbox_to_anchor=(1.38, 0.0), title='PY 核心算法',
              title_fontsize=10)
    ax.text(0.05, 1.08, '（灰色虚线 = JS胶水层平均参考）',
            transform=ax.transAxes, fontsize=9, color=M['text_sub'])

    plt.title('雷达图 — PY核心算法 × Pass压缩效能', fontsize=15,
              fontweight='bold', color=M['text'], pad=28)
    save(fig, 'chart2_radar.png')


# ═══════════════════════════════════════════════════════════════
# Chart 3: 分组条形图 — Token消耗（PY主色 / JS对照）
# ═══════════════════════════════════════════════════════════════
def chart_grouped_bar():
    n = len(SAMPLES)
    x = np.arange(n)
    bw = 0.19

    orig = [s[2] for s in SAMPLES]
    p1v  = [s[3] for s in SAMPLES]
    p2v  = [s[4] for s in SAMPLES]
    p3v  = [s[5] for s in SAMPLES]
    ters = [s[6] for s in SAMPLES]

    colors_orig = [ROLE_COLOR[s[1]] for s in SAMPLES]
    colors_p1   = [M['pass1']] * n
    colors_p2   = [M['pass2']] * n
    colors_p3   = [M['pass3']] * n

    fig, ax = plt.subplots(figsize=(15, 7))
    fig.patch.set_facecolor(M['bg']); ax.set_facecolor(M['bg'])

    # 勿用 barh(宽度=token)：会把 x 轴拉到数百，竖条全挤在左侧。
    # 用列向浅色带区分样本即可。
    for i in range(n):
        ax.axvspan(i - 0.45, i + 0.45, color=M['bar_bg'], alpha=0.35, zorder=0)

    ax.bar(x - 1.5*bw, orig, bw, color=colors_orig, edgecolor='white', lw=0.8,
           label='原始 Token',  zorder=3)
    ax.bar(x - 0.5*bw, p1v,  bw, color=colors_p1,  edgecolor='white', lw=0.8,
           label='Pass1 语法剪枝',  zorder=3)
    ax.bar(x + 0.5*bw, p2v,  bw, color=colors_p2,  edgecolor='white', lw=0.8,
           label='Pass2 声明重构',  zorder=3)
    ax.bar(x + 1.5*bw, p3v,  bw, color=colors_p3,  edgecolor='white', lw=0.8,
           label='Pass3 结构压缩',  zorder=3)

    for i, (tv, role) in enumerate(zip(ters, [s[1] for s in SAMPLES])):
        if tv is not None:
            ax.scatter(i + 1.5*bw, tv, color='#5A7A8A', s=65, zorder=6,
                       marker='D', linewidths=0, label='Terser' if i==0 else '')

    for bar, val in zip(ax.bar(x - 1.5*bw, orig, bw), orig):
        ax.text(bar.get_x()+bar.get_width()/2, bar.get_height()+2,
                str(val), ha='center', va='bottom', fontsize=8.5,
                color=M['text_sub'], fontweight='bold')

    # 角色分隔 + 标签
    sep = 3.5
    ax.axvline(sep, color=M['grid'], linewidth=1.8, linestyle='--', alpha=0.9)
    ax.text(1.5, max(orig)*1.14, 'JS 胶水层（对照）', ha='center', va='bottom',
            fontsize=10.5, color=ROLE_COLOR['JS胶水层'], fontweight='bold')
    ax.text(5.5, max(orig)*1.14, 'PY 核心算法（主体）', ha='center', va='bottom',
            fontsize=10.5, color=ROLE_COLOR['PY核心算法'], fontweight='bold')

    ax.set_xticks(x)
    ax.set_xticklabels([f'{s[0]}\n[{s[7]}]' for s in SAMPLES],
                        fontsize=9.5, rotation=15, ha='center')
    ax.set_ylabel('Token 数量', fontsize=11, color=M['text'])
    ax.set_title('分组条形图 — 各阶段 Token 消耗（PY核心算法 / JS胶水层）', fontsize=14,
                 fontweight='bold', color=M['text'], pad=16)
    ax.set_xlim(-0.55, n - 0.45)
    ax.set_ylim(0, max(orig)*1.25)
    ax.yaxis.grid(True, linestyle='--', color=M['grid'], zorder=0)
    ax.set_axisbelow(True)

    handles, labs = ax.get_legend_handles_labels()
    by_label = dict(zip(labs, handles))
    ax.legend(by_label.values(), by_label.keys(), loc='upper right',
              framealpha=0.92, edgecolor=M['grid'], fontsize=9.5, ncol=3)
    save(fig, 'chart3_grouped_bar.png')


# ═══════════════════════════════════════════════════════════════
# Chart 4: 热力图 — PY核心算法 × 多维压缩率（JS作底色参考）
# ═══════════════════════════════════════════════════════════════
def chart_heatmap():
    """
    主区域（上方 4 行）：PY 核心算法 × 5 指标
    参考区域（下方 4 行）：JS 胶水层 × 同 5 指标（淡化背景）
    """
    py_data = np.array([metrics5(s) for s in PY_SAMPLES])
    js_data = np.array([metrics5(s) for s in JS_SAMPLES])
    # JS 淡化 50%
    js_data_alpha = js_data * 0.5

    combined = np.vstack([py_data, js_data_alpha])
    labels   = [s[0] for s in PY_SAMPLES] + [s[0] + ' (JS)' for s in JS_SAMPLES]
    m_labels = ['Pass1去除率','Pass2贡献率','Pass3压缩率','Terser优势','总节省率']
    py_hl    = list(range(4))          # 上 4 行高亮
    js_hl    = list(range(4, 8))       # 下 4 行淡化

    cmap = LinearSegmentedColormap.from_list('fm',
        ['#F7F5F0','#B8CDBA','#8DAE8D','#7BA37B'], N=256)

    fig, ax = plt.subplots(figsize=(13, 9))
    fig.patch.set_facecolor(M['bg']); ax.set_facecolor(M['bg'])

    im = ax.imshow(combined, cmap=cmap, aspect='auto', vmin=0, vmax=55)

    ax.set_xticks(np.arange(len(m_labels)) - 0.5, minor=True)
    ax.set_yticks(np.arange(len(labels)) - 0.5, minor=True)
    ax.grid(which='minor', color='white', linewidth=1.5)
    ax.tick_params(which='minor', size=0)
    ax.tick_params(which='major', size=0)

    ax.set_xticks(np.arange(len(m_labels)))
    ax.set_xticklabels(m_labels, fontsize=10, ha='center', color=M['text'])
    ax.set_yticks(np.arange(len(labels)))
    ax.set_yticklabels(labels, fontsize=10, color=M['text'])

    for i in range(len(labels)):
        for j in range(len(m_labels)):
            val = combined[i, j]
            color = 'white' if val > 28 else M['text']
            label = f'{val:.1f}' if not np.isnan(val) else '—'
            ax.text(j, i, label, ha='center', va='center',
                    fontsize=10, color=color, fontweight='bold')

    # 区块分隔线
    ax.axhline(3.5, color=M['text'], linewidth=2)
    ax.axhline(-0.5, color=M['text'], linewidth=2)
    # 列分隔
    for x in [0.5, 1.5, 2.5, 3.5]:
        ax.axvline(x, color='white', linewidth=0.8)

    # 区块标签
    ax.text(-1.3, 1.5, 'PY\n核心\n算法', ha='center', va='center',
            fontsize=10, color=ROLE_COLOR['PY核心算法'], fontweight='bold')
    ax.text(-1.3, 5.5, 'JS\n胶水\n层', ha='center', va='center',
            fontsize=10, color=ROLE_COLOR['JS胶水层'], fontweight='bold')

    cbar = plt.colorbar(im, ax=ax, shrink=0.82, pad=0.03)
    cbar.set_label('压缩率 (%)', fontsize=10, color=M['text'])
    cbar.outline.set_edgecolor(M['grid'])
    cbar.ax.tick_params(labelsize=8)

    ax.set_title('热力图 — 核心算法(上) / 胶水层(下) × 压缩率多维矩阵', fontsize=14,
                 fontweight='bold', color=M['text'], pad=14)
    for spine in ['top','right','left','bottom']:
        ax.spines[spine].set_visible(False)
    save(fig, 'chart4_heatmap.png')


# ═══════════════════════════════════════════════════════════════
# Chart 5: Benchmark 达标仪表盘
# ═══════════════════════════════════════════════════════════════
def chart_benchmark():
    metrics = [
        ('平均检索延迟',         94.9,  200,  'ms', True),
        ('代码校验准确率',      100.0,  99,   '%',  True),
        ('自动修复成功率',      100.0,  50,   '%',  True),
        ('Token 压缩率',         27.6,  20,   '%',  True),
        ('CodeBLEU 分数',        94.5,  70,   '%',  True),
        ('RAG Top-1 检索准确率',  14.3,  10,   '%',  True),
        ('场景生成成功率',      100.0,  50,   '%',  True),
    ]

    labels  = [m[0] for m in metrics]
    values  = [m[1] for m in metrics]
    targets = [m[2] for m in metrics]
    units   = [m[3] for m in metrics]
    passed  = [m[4] for m in metrics]
    n       = len(metrics)
    upper   = [t * 1.3 for t in targets]

    fig, ax = plt.subplots(figsize=(14, 7))
    fig.patch.set_facecolor(M['bg']); ax.set_facecolor(M['bg'])
    bar_h = 0.60
    # 进度条占 [0, 1]；数值与 PASS 分列，避免 norm_val≈1 时与右侧文字叠在一起
    x_val = 1.06
    x_stat = 1.26

    for i, (val, tgt, unit, ok, up) in enumerate(zip(values, targets, units, passed, upper)):
        ax.barh(i, 1.0, left=0, height=bar_h, color=M['bar_bg'], alpha=0.5, zorder=1)
        norm_val = min(val / up, 1.0)
        fc = M['pass_good'] if ok else M['pass_fail']
        ax.barh(i, norm_val, height=bar_h, color=fc,
                edgecolor='white', linewidth=0.8, alpha=0.92, zorder=3)
        tgt_norm = min(tgt / up, 1.0)
        ax.plot([tgt_norm, tgt_norm], [i - bar_h/2, i + bar_h/2],
                color=M['text'], linewidth=1.5, linestyle='--', zorder=4)
        ax.text(x_val, i, f'{val:.1f}{unit}',
                va='center', ha='left', fontsize=10, color=M['text'], fontweight='bold', zorder=5)
        s = '✓ PASS' if ok else '✗ FAIL'
        sc = '#5A7A5A' if ok else '#8A6B8A'
        ax.text(x_stat, i, s, va='center', ha='left', fontsize=10, color=sc,
                fontweight='bold', zorder=5)

    ax.set_yticks(range(n))
    ax.set_yticklabels(labels, fontsize=10.5, color=M['text'])
    ax.set_xlim(0, 1.42); ax.set_ylim(-0.55, n - 0.4)
    ax.set_xlabel('达标进度（虚线 = 目标值）', fontsize=10, color=M['text_sub'])
    ax.set_title('指标仪表盘 — Benchmark 达标率', fontsize=14,
                 fontweight='bold', color=M['text'], pad=14)
    for sp in ax.spines.values(): sp.set_visible(False)
    ax.tick_params(left=False, bottom=False); ax.xaxis.set_visible(False)
    ax.yaxis.grid(False)
    # 图例放在坐标轴右侧外部，避免与各行「PASS/FAIL」叠影
    fig.subplots_adjust(right=0.72)
    ax.legend(
        handles=[
            mpatches.Patch(color=M['pass_good'], label='通过 (PASS)'),
            mpatches.Patch(color=M['pass_fail'], label='未达标 (FAIL)'),
        ],
        loc='center left',
        bbox_to_anchor=(1.02, 0.5),
        borderaxespad=0,
        framealpha=0.92,
        edgecolor=M['grid'],
        fontsize=9.5,
    )
    save(fig, 'chart5_benchmark.png')


# ═══════════════════════════════════════════════════════════════
# Chart 6: 堆叠条形图 — PY各Pass节省量（JS作背景对照）
# ═══════════════════════════════════════════════════════════════
def chart_stacked():
    """
    主区域（PY 4样本）：三 Pass 各自节省 token 数（堆叠）
    背景（JS 4样本）：淡化显示 Terser 额外节省
    """
    names = [f'{s[0]}' for s in SAMPLES]
    roles = [s[1] for s in SAMPLES]

    p1s = [s[2]-s[3] for s in SAMPLES]
    p2s = [s[3]-s[4] for s in SAMPLES]
    p3s = [s[4]-s[5] for s in SAMPLES]
    ts  = [s[5]-s[6] if s[6] else 0 for s in SAMPLES]

    b1 = p1s
    b2 = [a+b for a,b in zip(p1s,p2s)]
    b3 = [a+b+c for a,b,c in zip(p1s,p2s,p3s)]
    totals = [s[2]-s[5] for s in SAMPLES]

    # 主色：PY = 薄荷绿系 / JS = 蓝灰系（淡化）
    p1c = [M['algo_main'] if r=='PY核心算法' else M['glue'] for r in roles]
    p2c = [M['algo2']      if r=='PY核心算法' else M['glue2'] for r in roles]
    p3c = [M['algo3']      if r=='PY核心算法' else M['glue3'] for r in roles]

    fig, ax = plt.subplots(figsize=(15, 7))
    fig.patch.set_facecolor(M['bg']); ax.set_facecolor(M['bg'])

    ax.bar(names, p1s, color=p1c, label='Pass1 语法剪枝节省',  edgecolor='white', lw=0.6, zorder=3)
    ax.bar(names, p2s, bottom=b1, color=p2c, label='Pass2 声明重构节省',  edgecolor='white', lw=0.6, zorder=3)
    ax.bar(names, p3s, bottom=b2, color=p3c, label='Pass3 结构压缩节省',  edgecolor='white', lw=0.6, zorder=3)
    ax.bar(names, ts,  bottom=b3, color=M['pass_ter'], label='Terser额外节省（JS）', edgecolor='white', lw=0.6, zorder=3)

    for i, tot in enumerate(totals):
        ax.text(i, tot + 1.5, f'{tot}', ha='center', va='bottom', fontsize=9.5,
                color=M['text'], fontweight='bold', zorder=7)

    # 纵轴上限：堆叠顶 + 柱顶数字，避免与图例抢位
    stack_tops = [b3[i] + ts[i] for i in range(len(names))]
    y_top = max(max(stack_tops, default=0) + 10, max(totals, default=0) + 12)
    ax.set_ylim(0, y_top)

    # 分隔 + 标签
    sep = 3.5
    ax.axvline(sep, color=M['grid'], linewidth=1.8, linestyle='--', alpha=0.9)
    ax.text(1.5, y_top * 0.96, 'JS 胶水层（对照）', ha='center', va='top',
            fontsize=10.5, color=ROLE_COLOR['JS胶水层'], fontweight='bold')
    ax.text(5.5, y_top * 0.96, 'PY 核心算法（主体）', ha='center', va='top',
            fontsize=10.5, color=ROLE_COLOR['PY核心算法'], fontweight='bold')

    ax.set_xticks(range(len(names)))
    ax.set_xticklabels(names, fontsize=10, rotation=12, ha='right')
    ax.set_ylabel('Token 节省量', fontsize=11, color=M['text'])
    ax.set_title('堆叠条形图 — 各Pass Token节省量分解（PY核心算法 / JS胶水层）', fontsize=14,
                 fontweight='bold', color=M['text'], pad=16)
    ax.yaxis.grid(True, linestyle='--', color=M['grid'], zorder=0)
    ax.set_axisbelow(True)
    # 图例放到坐标轴右侧外部，不挡柱顶数字
    fig.subplots_adjust(right=0.72)
    ax.legend(
        loc='center left',
        bbox_to_anchor=(1.02, 0.5),
        borderaxespad=0,
        framealpha=0.92,
        edgecolor=M['grid'],
        fontsize=10,
    )
    save(fig, 'chart6_stacked.png')


# ═══════════════════════════════════════════════════════════════
if __name__ == '__main__':
    print('\n  生成 HausRAGen 可视化图表（PY核心算法 / JS胶水层）...\n')
    chart_sunburst()
    chart_radar()
    chart_grouped_bar()
    chart_heatmap()
    chart_benchmark()
    chart_stacked()
    print('\n  全部完成！\n')

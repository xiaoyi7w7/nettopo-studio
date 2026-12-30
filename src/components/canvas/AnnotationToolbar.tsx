import React from 'react';
import { Button, InputNumber, Popconfirm, Tooltip } from 'antd';
import {
  ArrowRightOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  FontSizeOutlined,
  LineOutlined,
  LockOutlined,
  MinusOutlined,
  SwapOutlined,
  UnlockOutlined,
} from '@ant-design/icons';
import { useUIStore } from '../../store/useUIStore';
import { useProjectStore } from '../../store/useProjectStore';
import { AnnotationArrow, AnnotationKind, AnnotationLayer, CanvasAnnotation } from '../../types';

const EMPTY_ANNOTATIONS: CanvasAnnotation[] = [];

const PRESET_COLORS = [
  { hex: '#ef4444', name: '警示红' },
  { hex: '#22c55e', name: '安全绿' },
  { hex: '#3b82f6', name: '科技蓝' },
  { hex: '#f59e0b', name: '高亮橙' },
  { hex: '#8b5cf6', name: '优雅紫' },
  { hex: '#0f172a', name: '深曜黑' },
];

export const AnnotationToolbar: React.FC = () => {
  const open = useUIStore((s) => s.annotationPanelOpen);
  const setOpen = useUIStore((s) => s.setAnnotationPanelOpen);
  const tool = useUIStore((s) => s.annotationTool);
  const setTool = useUIStore((s) => s.setAnnotationTool);
  const style = useUIStore((s) => s.annotationStyle);
  const updateStyle = useUIStore((s) => s.updateAnnotationStyle);
  const layers = useUIStore((s) => s.canvasLayers);
  const updateLayers = useUIStore((s) => s.updateCanvasLayers);
  const selection = useUIStore((s) => s.selection);
  const setSelection = useUIStore((s) => s.setSelection);

  const rawAnnotations = useProjectStore((s) => s.currentProject?.annotations);
  const annotations = rawAnnotations ?? EMPTY_ANNOTATIONS;
  const updateAnnotation = useProjectStore((s) => s.updateAnnotation);
  const clearAnnotations = useProjectStore((s) => s.clearAnnotations);

  if (!open) return null;

  const selectedAnnotation =
    selection.kind === 'annotation'
      ? annotations.find((a) => a.id === selection.id)
      : undefined;

  const behindCount = annotations.filter((a) => a.layer === 'behind').length;
  const frontCount = annotations.filter((a) => a.layer === 'front').length;

  const tools: Array<{ key: AnnotationKind; label: string; icon: React.ReactNode }> = [
    { key: 'freehand', label: '自由线', icon: <EditOutlined /> },
    { key: 'line', label: '直线', icon: <LineOutlined /> },
    { key: 'text', label: '文字', icon: <FontSizeOutlined /> },
  ];

  const arrows: Array<{ key: AnnotationArrow; label: string; icon: React.ReactNode }> = [
    { key: 'none', label: '无', icon: <MinusOutlined /> },
    { key: 'single', label: '单向', icon: <ArrowRightOutlined /> },
    { key: 'double', label: '双向', icon: <SwapOutlined /> },
  ];

  const layerOptions: Array<{ key: AnnotationLayer; label: string; desc: string }> = [
    { key: 'behind', label: '设备后', desc: '不遮挡设备与连线' },
    { key: 'front', label: '设备前', desc: '置顶醒目标注' },
  ];

  const toolLabelMap: Record<AnnotationKind, string> = {
    freehand: '自由线绘制中',
    line: '直线绘制中',
    text: '文字放置中',
  };

  return (
    <div
      className="fixed left-[72px] top-28 z-30 w-[316px] bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-2xl shadow-[0_14px_36px_rgba(15,23,42,0.14)] flex flex-col overflow-hidden select-none"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* 顶部标题栏 */}
      <div className="px-4 py-3 bg-gradient-to-r from-slate-50 to-blue-50/60 border-b border-slate-200/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center text-xs shadow-sm">
            <EditOutlined />
          </div>
          <span className="text-[13.5px] font-bold text-slate-800">画布标注与图层</span>
          {tool ? (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
              {toolLabelMap[tool]}
            </span>
          ) : (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
              共 {annotations.length} 项
            </span>
          )}
        </div>
        <button
          className="w-6 h-6 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center border-0 bg-transparent cursor-pointer transition-colors"
          onClick={() => setOpen(false)}
          title="关闭标注面板"
        >
          <CloseOutlined className="text-xs" />
        </button>
      </div>

      {/* 主体内容区 */}
      <div className="p-3.5 space-y-3.5 max-h-[calc(100vh-170px)] overflow-y-auto">
        {/* 简洁操作提示 */}
        <div className="text-[11px] leading-relaxed text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl px-2.5 py-2">
          线条：画布拖拽绘制（按住 Shift 直线吸附、双击线删除）；文字：点击放置（双击可编辑）。标注随项目保存、不进入布线表。
        </div>

        {/* 1. 绘制工具 */}
        <div>
          <div className="text-[11.5px] font-semibold text-slate-600 mb-1.5">绘制工具</div>
          <div className="grid grid-cols-3 gap-1.5">
            {tools.map((t) => {
              const active = tool === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => setTool(active ? null : t.key)}
                  className={`h-9 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    active
                      ? 'bg-blue-600 border-blue-600 text-white shadow-sm shadow-blue-500/30'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-blue-400 hover:text-blue-600'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. 图层管理 */}
        <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-slate-600">
              新建图层位置
            </span>
            <span className="text-[10.5px] text-slate-400">每条标注独立生效</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {layerOptions.map((opt) => {
              const active = style.layer === opt.key;
              return (
                <button
                  key={opt.key}
                  onClick={() => updateStyle({ layer: opt.key })}
                  className={`px-2.5 py-2 rounded-xl border text-left cursor-pointer transition-all ${
                    active
                      ? 'bg-blue-50/90 border-blue-500 text-blue-700 shadow-sm'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center justify-between">
                    <span>{opt.label}</span>
                    <span className="text-[10px] font-normal opacity-75">
                      {opt.key === 'behind' ? behindCount : frontCount}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{opt.desc}</div>
                </button>
              );
            })}
          </div>

          {/* 选中标注快速切层 */}
          {selectedAnnotation && (
            <div className="flex items-center justify-between bg-indigo-50/70 border border-indigo-200/80 rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] text-indigo-700 font-medium">
                已选标注（{selectedAnnotation.layer === 'front' ? '设备前' : '设备后'}）
              </span>
              <Button
                size="small"
                type="link"
                className="p-0 h-auto text-[11px]"
                onClick={() =>
                  updateAnnotation(selectedAnnotation.id, {
                    layer: selectedAnnotation.layer === 'front' ? 'behind' : 'front',
                  })
                }
              >
                切至{selectedAnnotation.layer === 'front' ? '设备后' : '设备前'}
              </Button>
            </div>
          )}

          {/* 图层显示与锁定 */}
          <div className="bg-slate-50/90 border border-slate-200/70 rounded-xl p-2 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-500 px-0.5">图层显示与锁定</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() =>
                  updateLayers({ showBehindAnnotations: !layers.showBehindAnnotations })
                }
                className={`h-7 px-2 rounded-lg border text-[11px] flex items-center justify-between cursor-pointer transition-colors ${
                  layers.showBehindAnnotations
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                }`}
              >
                <span>设备后标注</span>
                {layers.showBehindAnnotations ? (
                  <EyeOutlined className="text-blue-500" />
                ) : (
                  <EyeInvisibleOutlined />
                )}
              </button>
              <button
                onClick={() =>
                  updateLayers({ showFrontAnnotations: !layers.showFrontAnnotations })
                }
                className={`h-7 px-2 rounded-lg border text-[11px] flex items-center justify-between cursor-pointer transition-colors ${
                  layers.showFrontAnnotations
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                }`}
              >
                <span>设备前标注</span>
                {layers.showFrontAnnotations ? (
                  <EyeOutlined className="text-blue-500" />
                ) : (
                  <EyeInvisibleOutlined />
                )}
              </button>
              <button
                onClick={() => updateLayers({ showZones: !layers.showZones })}
                className={`h-7 px-2 rounded-lg border text-[11px] flex items-center justify-between cursor-pointer transition-colors ${
                  layers.showZones
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                }`}
              >
                <span>网络区域框</span>
                {layers.showZones ? (
                  <EyeOutlined className="text-blue-500" />
                ) : (
                  <EyeInvisibleOutlined />
                )}
              </button>
              <button
                onClick={() => updateLayers({ lockAnnotations: !layers.lockAnnotations })}
                className={`h-7 px-2 rounded-lg border text-[11px] flex items-center justify-between cursor-pointer transition-colors ${
                  layers.lockAnnotations
                    ? 'bg-amber-50 border-amber-300 text-amber-700'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <span>{layers.lockAnnotations ? '已锁定标注' : '允许拖动'}</span>
                {layers.lockAnnotations ? <LockOutlined /> : <UnlockOutlined className="text-slate-400" />}
              </button>
            </div>
          </div>
        </div>

        {/* 3. 线条样式（箭头 / 虚实线 / 粗细） */}
        <div
          className={`pt-2.5 border-t border-slate-100 space-y-2.5 transition-opacity ${
            tool === 'text' ? 'opacity-50' : 'opacity-100'
          }`}
        >
          <div>
            <div className="text-[11.5px] font-semibold text-slate-600 mb-1.5">
              箭头方向 <span className="font-normal text-slate-400">（直线/自由线）</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {arrows.map((a) => {
                const active = style.arrow === a.key;
                return (
                  <button
                    key={a.key}
                    onClick={() => updateStyle({ arrow: a.key })}
                    className={`h-8 rounded-lg border text-xs flex items-center justify-center gap-1 cursor-pointer transition-all ${
                      active
                        ? 'bg-blue-50 border-blue-500 text-blue-700 font-semibold'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {a.icon}
                    <span>{a.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-7">
              <div className="text-[11.5px] font-semibold text-slate-600 mb-1">线型</div>
              <div className="grid grid-cols-2 gap-1 bg-slate-100 p-0.5 rounded-lg">
                <button
                  onClick={() => updateStyle({ lineStyle: 'solid' })}
                  className={`h-7 rounded-md text-xs flex items-center justify-center gap-1 border-0 cursor-pointer transition-all ${
                    style.lineStyle === 'solid'
                      ? 'bg-white text-blue-600 font-semibold shadow-sm'
                      : 'bg-transparent text-slate-600 hover:text-slate-800'
                  }`}
                >
                  <span className="w-4 border-t-2 border-current inline-block" />
                  实线
                </button>
                <button
                  onClick={() => updateStyle({ lineStyle: 'dashed' })}
                  className={`h-7 rounded-md text-xs flex items-center justify-center gap-1 border-0 cursor-pointer transition-all ${
                    style.lineStyle === 'dashed'
                      ? 'bg-white text-blue-600 font-semibold shadow-sm'
                      : 'bg-transparent text-slate-600 hover:text-slate-800'
                  }`}
                >
                  <span className="w-4 border-t-2 border-dashed border-current inline-block" />
                  虚线
                </button>
              </div>
            </div>
            <div className="col-span-5">
              <div className="text-[11.5px] font-semibold text-slate-600 mb-1">粗细 px</div>
              <InputNumber
                size="small"
                min={1}
                max={16}
                className="w-full"
                value={style.strokeWidth}
                onChange={(v) => updateStyle({ strokeWidth: Number(v) || 3 })}
              />
            </div>
          </div>
        </div>

        {/* 4. 文字字号与颜色 */}
        <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold text-slate-600">文字字号 px</span>
            <div className="flex items-center gap-1.5">
              <InputNumber
                size="small"
                min={10}
                max={72}
                className="w-20"
                value={style.fontSize}
                onChange={(v) => updateStyle({ fontSize: Number(v) || 20 })}
              />
              <Tooltip title={style.fontWeight === 'bold' ? '已加粗' : '常规字重'}>
                <button
                  onClick={() =>
                    updateStyle({
                      fontWeight: style.fontWeight === 'bold' ? 'normal' : 'bold',
                    })
                  }
                  className={`w-7 h-6 rounded-md border text-xs font-bold cursor-pointer transition-colors ${
                    style.fontWeight === 'bold'
                      ? 'bg-blue-50 border-blue-500 text-blue-700'
                      : 'bg-white border-slate-200 text-slate-500'
                  }`}
                >
                  B
                </button>
              </Tooltip>
            </div>
          </div>

          <div>
            <div className="text-[11.5px] font-semibold text-slate-600 mb-1.5">颜色</div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {PRESET_COLORS.map((c) => {
                  const active = style.color.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <Tooltip key={c.hex} title={c.name}>
                      <button
                        onClick={() => updateStyle({ color: c.hex })}
                        className={`w-7 h-7 rounded-full cursor-pointer transition-transform border-2 ${
                          active
                            ? 'scale-110 border-slate-900 ring-2 ring-blue-300'
                            : 'border-white shadow-sm hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    </Tooltip>
                  );
                })}
              </div>
              <Tooltip title="自定义颜色">
                <label className="w-7 h-7 rounded-full border border-slate-300 overflow-hidden cursor-pointer flex items-center justify-center bg-gradient-to-tr from-rose-400 via-amber-300 to-sky-400 shadow-sm hover:scale-105 transition-transform">
                  <input
                    type="color"
                    className="opacity-0 w-0 h-0"
                    value={style.color}
                    onChange={(e) => updateStyle({ color: e.target.value })}
                  />
                </label>
              </Tooltip>
            </div>
          </div>
        </div>
      </div>

      {/* 底部操作栏 */}
      <div className="px-3.5 py-2.5 bg-slate-50/90 border-t border-slate-200/80 flex items-center justify-between gap-2">
        <Button
          size="small"
          icon={<CloseOutlined />}
          disabled={!tool}
          onClick={() => setTool(null)}
          className="flex-1"
        >
          退出绘制
        </Button>
        <Popconfirm
          title={`确认清除全部 ${annotations.length} 条画布标注？`}
          okText="确认清除"
          cancelText="取消"
          disabled={annotations.length === 0}
          onConfirm={() => {
            clearAnnotations();
            if (selection.kind === 'annotation') setSelection({ kind: 'none' });
          }}
        >
          <Button
            size="small"
            danger
            icon={<DeleteOutlined />}
            disabled={annotations.length === 0}
            className="flex-1"
          >
            清除全部 ({annotations.length})
          </Button>
        </Popconfirm>
      </div>
    </div>
  );
};

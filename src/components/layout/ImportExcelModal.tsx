import React, { useState } from 'react';
import { Alert, Button, message, Modal, Select, Space, Table, Upload } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import {
  ColumnMapping,
  convertRowsToDevices,
  guessColumnMapping,
  ParsedSheetPreview,
  readExcelSheetPreview,
} from '../../io/excelImport';
import { useProjectStore } from '../../store/useProjectStore';
import { useUIStore } from '../../store/useUIStore';

export const ImportExcelModal: React.FC = () => {
  const open = useUIStore((s) => s.importExcelOpen);
  const setOpen = useUIStore((s) => s.setImportExcelOpen);
  const batchAddDevices = useProjectStore((s) => s.batchAddDevices);

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ParsedSheetPreview | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({ name: '' });
  const [loading, setLoading] = useState(false);

  const handleFile = async (f: File, sheetName?: string) => {
    setLoading(true);
    try {
      const p = await readExcelSheetPreview(f, sheetName);
      setFile(f);
      setPreview(p);
      setMapping(guessColumnMapping(p.headers));
    } catch (err) {
      message.error(`解析 Excel 失败: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = () => {
    if (!preview || !mapping.name) {
      message.warning('请至少指定“设备名称”对应的列');
      return;
    }
    const devices = convertRowsToDevices(preview.rows, mapping);
    if (devices.length === 0) {
      message.warning('未识别到有效设备行');
      return;
    }
    batchAddDevices(devices);
    message.success(`成功导入 ${devices.length} 台设备到左侧「待摆放设备池」`);
    setOpen(false);
    setPreview(null);
    setFile(null);
  };

  const headerOpts = (preview?.headers ?? []).map((h) => ({ value: h, label: h }));

  return (
    <Modal
      title="从 Excel 设备清单导入（生成待摆放设备池）"
      open={open}
      width={720}
      onCancel={() => setOpen(false)}
      footer={
        <Space>
          <Button onClick={() => setOpen(false)}>取消</Button>
          <Button type="primary" disabled={!preview} onClick={handleConfirm}>
            导入设备池 ({preview?.rows.length ?? 0} 条)
          </Button>
        </Space>
      }
    >
      {!preview ? (
        <Upload.Dragger
          accept=".xlsx,.xlsm"
          showUploadList={false}
          beforeUpload={(f) => {
            handleFile(f);
            return false;
          }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">点击或拖拽上传 .xlsx / .xlsm 设备清单文件</p>
          <p className="ant-upload-hint">
            支持本工具导出的设备清单，或参考设计文件中的「3、设备清单【基线】」
          </p>
        </Upload.Dragger>
      ) : (
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between bg-slate-50 p-2 rounded border border-slate-200">
            <div className="flex items-center gap-2">
              <span className="text-slate-500">选择工作表：</span>
              <Select
                size="small"
                className="w-56"
                loading={loading}
                value={preview.selectedSheet}
                onChange={(s) => file && handleFile(file, s)}
                options={preview.sheetNames.map((s) => ({ value: s, label: s }))}
              />
            </div>
            <Button size="small" onClick={() => setPreview(null)}>
              重新选文件
            </Button>
          </div>

          <Alert
            type="info"
            showIcon
            message="请核对自动识别的字段映射（带 * 为必填），导入后设备将进入左侧「待摆放设备池」"
          />

          <div className="grid grid-cols-3 gap-2">
            {[
              { key: 'name', label: '* 设备名称' },
              { key: 'category', label: '设备类型' },
              { key: 'room', label: '机房' },
              { key: 'floor', label: '楼层' },
              { key: 'rack', label: '机柜' },
              { key: 'uPos', label: 'U位' },
              { key: 'brand', label: '品牌' },
              { key: 'model', label: '型号' },
              { key: 'mgmtIp', label: '管理地址' },
            ].map((item) => (
              <div key={item.key}>
                <div className="text-slate-500 mb-0.5">{item.label}</div>
                <Select
                  size="small"
                  allowClear={item.key !== 'name'}
                  className="w-full"
                  value={mapping[item.key as keyof ColumnMapping]}
                  onChange={(v) => setMapping({ ...mapping, [item.key]: v })}
                  options={headerOpts}
                />
              </div>
            ))}
          </div>

          <div>
            <div className="text-slate-500 mb-1">数据预览（前 5 行）</div>
            <Table
              size="small"
              pagination={false}
              scroll={{ x: 650 }}
              dataSource={preview.rows.slice(0, 5).map((r, i) => ({ ...r, _k: i }))}
              rowKey="_k"
              columns={preview.headers.slice(0, 8).map((h) => ({
                title: h,
                dataIndex: h,
                ellipsis: true,
                width: 110,
              }))}
            />
          </div>
        </div>
      )}
    </Modal>
  );
};

import React, { useEffect, useState } from 'react';
import { message, Modal, Switch, Table, Tag } from 'antd';
import { apiListUsers, apiSetUserPermission, AuthUser } from '../../api/onlineApi';

interface UserPermissionsModalProps {
  open: boolean;
  onClose: () => void;
}

export const UserPermissionsModal: React.FC<UserPermissionsModalProps> = ({ open, onClose }) => {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const list = await apiListUsers();
      setUsers(list);
    } catch (err) {
      message.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadUsers();
    }
  }, [open]);

  const handleToggle = async (
    username: string,
    field: 'canViewOnline' | 'canEditOnline',
    nextVal: boolean
  ) => {
    const payload =
      field === 'canEditOnline'
        ? { canEditOnline: nextVal, ...(nextVal ? { canViewOnline: true } : {}) }
        : { canViewOnline: nextVal, ...(!nextVal ? { canEditOnline: false } : {}) };
    try {
      const updated = await apiSetUserPermission(username, payload);
      setUsers((prev) => prev.map((u) => (u.username === username ? updated : u)));
      const label = updated.canEditOnline
        ? '在线项目读写权限'
        : updated.canViewOnline
          ? '在线项目只读权限'
          : '仅本地项目权限';
      message.success(`已将「${username}」更新为：${label}`);
    } catch (err) {
      message.error((err as Error).message);
    }
  };

  return (
    <Modal
      title="用户权限管理（管理员专属）"
      open={open}
      onCancel={onClose}
      footer={null}
      width={760}
    >
      <div className="text-xs text-slate-500 mb-3">
        新注册用户默认无在线项目查看与编辑权限（仅可使用本地项目）。开启「可编辑」将自动授予「可查看」；关闭「可查看」将同时收回「可编辑」。
      </div>
      <Table
        size="small"
        loading={loading}
        pagination={false}
        rowKey="username"
        dataSource={users}
        scroll={{ y: 360 }}
        columns={[
          { title: '用户名', dataIndex: 'username', width: 150 },
          {
            title: '角色',
            dataIndex: 'role',
            width: 90,
            render: (r) =>
              r === 'admin' ? (
                <Tag color="gold" className="m-0">管理员</Tag>
              ) : (
                <Tag className="m-0">普通用户</Tag>
              ),
          },
          {
            title: '注册时间',
            dataIndex: 'createdAt',
            width: 165,
            render: (ts) => (ts ? new Date(ts).toLocaleString() : '-'),
          },
          {
            title: '在线查看（读）',
            width: 120,
            align: 'center',
            render: (_, rec) =>
              rec.role === 'admin' ? (
                <Tag color="green" className="m-0">全部权限</Tag>
              ) : (
                <Switch
                  size="small"
                  checked={rec.canViewOnline}
                  checkedChildren="可查看"
                  unCheckedChildren="无权限"
                  onChange={(v) => handleToggle(rec.username, 'canViewOnline', v)}
                />
              ),
          },
          {
            title: '在线编辑（写）',
            width: 120,
            align: 'center',
            render: (_, rec) =>
              rec.role === 'admin' ? (
                <Tag color="green" className="m-0">全部权限</Tag>
              ) : (
                <Switch
                  size="small"
                  checked={rec.canEditOnline}
                  checkedChildren="可编辑"
                  unCheckedChildren="无权限"
                  onChange={(v) => handleToggle(rec.username, 'canEditOnline', v)}
                />
              ),
          },
        ]}
      />
    </Modal>
  );
};

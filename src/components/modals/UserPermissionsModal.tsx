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

  const handleToggle = async (username: string, nextVal: boolean) => {
    try {
      const updated = await apiSetUserPermission(username, nextVal);
      setUsers((prev) => prev.map((u) => (u.username === username ? updated : u)));
      message.success(`已${nextVal ? '授予' : '收回'}「${username}」在线项目编辑权限`);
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
      width={660}
    >
      <div className="text-xs text-slate-500 mb-3">
        新注册用户默认仅可创建和修改「本地项目」，管理员可在此处为用户开启「修改在线项目」权限。
      </div>
      <Table
        size="small"
        loading={loading}
        pagination={false}
        rowKey="username"
        dataSource={users}
        scroll={{ y: 360 }}
        columns={[
          { title: '用户名', dataIndex: 'username', width: 160 },
          {
            title: '角色',
            dataIndex: 'role',
            width: 100,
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
            width: 170,
            render: (ts) => (ts ? new Date(ts).toLocaleString() : '-'),
          },
          {
            title: '在线项目编辑权限',
            width: 150,
            align: 'center',
            render: (_, rec) =>
              rec.role === 'admin' ? (
                <Tag color="green" className="m-0">默认全部权限</Tag>
              ) : (
                <Switch
                  size="small"
                  checked={rec.canEditOnline}
                  checkedChildren="可编辑"
                  unCheckedChildren="仅只读"
                  onChange={(v) => handleToggle(rec.username, v)}
                />
              ),
          },
        ]}
      />
    </Modal>
  );
};

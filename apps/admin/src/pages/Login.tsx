import { useLogin } from '@refinedev/core';
import { Alert, Button, Card, Form, Input, Typography } from 'antd';
import { LockOutlined, MobileOutlined } from '@ant-design/icons';

export function Login() {
  const { mutate: login, isPending, error } = useLogin<{ login: string; password: string }>() as any;
  return (
    <div className="ub-login">
      <Card style={{ width: '100%', maxWidth: 400, borderRadius: 16 }} styles={{ body: { padding: 32 } }}>
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <img src="/logo.png" alt="Umrahbooking.pk" width={88} height={88} />
          <Typography.Title level={3} style={{ margin: '12px 0 0' }}>Staff dashboard</Typography.Title>
          <Typography.Text type="secondary">Hujjaj Umrah Booking (Pvt) Ltd</Typography.Text>
        </div>
        {error && <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} />}
        <Form layout="vertical" onFinish={(v) => login(v)} requiredMark={false}>
          <Form.Item name="login" label="Mobile number or email" rules={[{ required: true }]}>
            <Input size="large" prefix={<MobileOutlined />} placeholder="03xx xxxxxxx" autoComplete="username" />
          </Form.Item>
          <Form.Item name="password" label="Password" rules={[{ required: true }]}>
            <Input.Password size="large" prefix={<LockOutlined />} autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" size="large" block loading={isPending}>Login</Button>
        </Form>
      </Card>
    </div>
  );
}

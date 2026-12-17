import { useEffect } from 'react';
import { App, Button, Card, Col, Form, Input, Row, Space, Switch, Upload } from 'antd';
import { MinusCircleOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons';
import { useApi } from '../useApi';
import { API_URL, put, upload } from '../api';
import { PageHead } from '../Layout';

/** Website content: home banners, About and Hajj page text, licence numbers, contact details. */
export function Content() {
  const { message } = App.useApp();
  const { data, reload } = useApi('/admin/content');
  const [f] = Form.useForm();
  useEffect(() => { if (data) f.setFieldsValue({ ...data.content, contact: data.contact }); }, [data, f]);
  const save = async (v: any) => { try { await put('/admin/content', v); message.success('Website updated'); reload(); } catch (e) { message.error((e as Error).message); } };
  const sendImage = async (file: File, name: number) => {
    const fd = new FormData();
    fd.append('image', file);
    try { const r = await upload('/admin/content/images', fd); f.setFieldValue(['banners', name, 'image'], r.url); } catch (e) { message.error((e as Error).message); }
    return false;
  };
  return (
    <>
      <PageHead title="Website content" sub="What visitors see on the home, About, Hajj and Contact pages" />
      <Form form={f} layout="vertical" onFinish={save}>
        <Row gutter={[16, 16]}>
          <Col xs={24} xl={14}>
            <Card title="Home banners">
              <Form.List name="banners">
                {(fields, { add, remove }) => (
                  <>
                    {fields.map((fl) => (
                      <Card key={fl.key} size="small" style={{ marginBottom: 10, background: '#fafbfc' }} extra={<Space><Form.Item name={[fl.name, 'active']} valuePropName="checked" noStyle><Switch size="small" checkedChildren="On" unCheckedChildren="Off" /></Form.Item><MinusCircleOutlined onClick={() => remove(fl.name)} aria-label="Remove banner" /></Space>}>
                        <Form.Item name={[fl.name, 'title']} label="Title" rules={[{ required: true }]}><Input /></Form.Item>
                        <Form.Item name={[fl.name, 'subtitle']} label="Subtitle"><Input /></Form.Item>
                        <Row gutter={8}>
                          <Col xs={24} md={12}><Form.Item name={[fl.name, 'link']} label="Button link"><Input placeholder="/umrah-packages" /></Form.Item></Col>
                          <Col xs={24} md={12}>
                            <Form.Item label="Image">
                              <Space>
                                <Upload showUploadList={false} accept=".jpg,.jpeg,.png,.webp" beforeUpload={(file) => sendImage(file, fl.name)}><Button icon={<UploadOutlined />}>Upload</Button></Upload>
                                <Form.Item noStyle shouldUpdate>{() => { const img = f.getFieldValue(['banners', fl.name, 'image']); return img ? <img src={`${API_URL.replace(/\/v1$/, '')}${img}`} alt="" style={{ height: 32, borderRadius: 4 }} /> : null; }}</Form.Item>
                              </Space>
                            </Form.Item>
                            <Form.Item name={[fl.name, 'image']} hidden><Input /></Form.Item>
                          </Col>
                        </Row>
                      </Card>
                    ))}
                    <Button icon={<PlusOutlined />} onClick={() => add({ active: true })}>Add banner</Button>
                  </>
                )}
              </Form.List>
            </Card>
            <Card title="Pages" style={{ marginTop: 16 }}>
              <Form.Item name="aboutText" label="About us"><Input.TextArea rows={8} /></Form.Item>
              <Form.Item name="hajjText" label="Hajj page"><Input.TextArea rows={6} /></Form.Item>
            </Card>
          </Col>
          <Col xs={24} xl={10}>
            <Card title="Contact details">
              {[['phone', 'Phone'], ['whatsapp', 'WhatsApp'], ['email', 'Email'], ['address', 'Office address'], ['officeHours', 'Office hours']].map(([k, l]) => <Form.Item key={k} name={['contact', k]} label={l}><Input /></Form.Item>)}
            </Card>
            <Card title="Licence numbers" style={{ marginTop: 16 }}>
              <Form.List name="licences">
                {(fields, { add, remove }) => (
                  <>
                    {fields.map((fl) => <Space key={fl.key} style={{ display: 'flex', marginBottom: 8 }}><Form.Item name={fl.name} noStyle><Input placeholder="e.g. Ministry of Religious Affairs licence 1234" style={{ width: 320 }} /></Form.Item><MinusCircleOutlined onClick={() => remove(fl.name)} aria-label="Remove" /></Space>)}
                    <Button icon={<PlusOutlined />} onClick={() => add('')}>Add licence</Button>
                  </>
                )}
              </Form.List>
            </Card>
            <Button type="primary" htmlType="submit" size="large" block style={{ marginTop: 16 }}>Save website content</Button>
          </Col>
        </Row>
      </Form>
    </>
  );
}

import type { ThemeConfig } from 'antd';

/** Brand colours from the specification: green main, navy second, gold highlight. */
export const theme: ThemeConfig = {
  token: {
    colorPrimary: '#1FA055',
    colorInfo: '#1B3A6B',
    colorLink: '#1FA055',
    colorTextHeading: '#1B3A6B',
    borderRadius: 10,
    fontFamily: 'Poppins, Inter, system-ui, sans-serif',
  },
  components: {
    Layout: { siderBg: '#1B3A6B', headerBg: '#ffffff', bodyBg: '#F5F7FA' },
    Menu: { darkItemBg: '#1B3A6B', darkSubMenuItemBg: '#16305a', darkItemSelectedBg: '#1FA055' },
    Table: { headerBg: '#f8fafc', headerColor: '#1B3A6B' },
    Card: { headerFontSize: 15 },
  },
};

export type UaInfo = { device: '手机' | '桌面' | '平板'; browser: string; os: string };

export function parseUa(ua: string): UaInfo {
  const u = ua || '';

  let device: UaInfo['device'] = '桌面';
  if (/iPad|Tablet/i.test(u)) device = '平板';
  else if (/Mobi|Android|iPhone|HarmonyOS/i.test(u)) device = '手机';

  let browser = '其他';
  if (/MicroMessenger/i.test(u)) browser = '微信';
  else if (/Edg\//i.test(u)) browser = 'Edge';
  else if (/Chrome\//i.test(u) && !/Chromium/i.test(u)) browser = 'Chrome';
  else if (/Firefox\//i.test(u)) browser = 'Firefox';
  else if (/Safari\//i.test(u)) browser = 'Safari';
  else if (/curl|bot|spider/i.test(u)) browser = '爬虫/脚本';

  let os = '其他';
  if (/Windows NT 10/i.test(u)) os = 'Windows 10/11';
  else if (/Windows/i.test(u)) os = 'Windows';
  else if (/iPhone|iPad|iOS/i.test(u)) os = 'iOS';
  else if (/Android/i.test(u)) os = 'Android';
  else if (/Mac OS X/i.test(u)) os = 'macOS';
  else if (/Linux/i.test(u)) os = 'Linux';

  return { device, browser, os };
}

export function refererHost(referer: string | undefined): string {
  if (!referer) return '直接访问';
  try {
    return new URL(referer).hostname || '直接访问';
  } catch {
    return '直接访问';
  }
}

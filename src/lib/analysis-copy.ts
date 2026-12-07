import {MAX_AGE_HOURS, type AnalysisReport} from './starlink';
import type {Locale} from './i18n';

const englishCities: Record<string, string> = {
  上海: 'Shanghai',
  北京: 'Beijing',
  深圳: 'Shenzhen',
  成都: 'Chengdu',
  自定义位置: 'Custom location',
};
export function stationName(city: string, locale: Locale) {
  return locale === 'zh' ? city : (englishCities[city] ?? city);
}

const englishMessages: Record<string, string> = {
  'CelesTrak 主源本次返回 HTTP 503；使用 findstarlink 的 CelesTrak SupGP 镜像。完整性以镜像发布内容为准。':
    'CelesTrak returned HTTP 503. This catalog uses the CelesTrak SupGP mirror from findstarlink and is limited to its published records.',
  '使用 findstarlink 第三方 CelesTrak SupGP 镜像；完整性以该镜像发布内容为准。':
    'The catalog uses the CelesTrak SupGP mirror from findstarlink and is limited to its published records.',
  '使用 findstarlink 第三方 CelesTrak SupGP 镜像；完整性以该镜像发布内容为准。 主源暂不可用。':
    'The primary source was unavailable. This catalog uses the CelesTrak SupGP mirror from findstarlink and is limited to its published records.',
  所有计算参数须为有效数字: 'Enter a valid number for every parameter.',
  '经纬度或站高超出范围（站高 -500～10000 m）':
    'Check the coordinates and use a station height between −500 and 10,000 m.',
  '开始时间须位于 1957～2100 年': 'Choose a start time between 1957 and 2100.',
  '时长 1～1440 分钟；仰角 0～90°；频率 0～100 GHz；采样步长 5/10/30/60/120 秒':
    'Use 1–1,440 min, an elevation of 0–90°, a positive frequency up to 100 GHz, and a sampling interval of 5, 10, 30, 60 or 120 s.',
  '计算量超过 1200 万次传播，请缩短时间或增大采样步长':
    'This run exceeds 12 million propagations. Shorten the time span or increase the sampling interval.',
  '无法通过 IP 地址定位，请明确提供 lat 和 lon': 'Could not locate the request IP. Provide lat and lon explicitly.',
  'lat 和 lon 必须同时提供': 'Provide both lat and lon, or omit both to use IP geolocation.',
  '请先载入真实 Starlink 星历。': 'Load the Starlink catalog before starting the analysis.',
  '请填写完整的计算参数。': 'Complete all analysis parameters.',
  参数无效: 'Invalid analysis parameters.',
  计算失败: 'Analysis failed.',
  '计算线程无法启动，请使用文档中的服务端 API。':
    'The analysis worker could not start. Use the server API described in the documentation.',
  计算线程不可用: 'The analysis worker is unavailable.',
  '浏览器未允许本地保存。': 'Your browser could not save these settings locally.',
  '本地任务记录无法读取，可重新保存。': 'Saved task records could not be read. You can save the settings again.',
  '任务参数已保存，重新打开时会使用当时可用的最新目录计算。':
    'Settings saved. Reopening this task runs the analysis with the latest available catalog.',
  'CSV 导出已开始，包含星历来源与计算参数。':
    'CSV export started, including the orbit data source and analysis settings.',
  'JSON 导出已开始，包含星历来源与计算参数。':
    'JSON export started, including the orbit data source and analysis settings.',
};
export function analysisMessage(message: string, locale: Locale) {
  if (locale === 'zh') return message;
  return englishMessages[message] ?? message;
}

export function reportInference(report: AnalysisReport, locale: Locale) {
  if (locale === 'zh') return report.inference;
  const n = (value: number) => value.toLocaleString('en-US');
  const lines = [
    `Of ${n(report.totalSatellites)} Starlink satellites, ${n(report.usedSatellites)} met the ±${MAX_AGE_HOURS} h epoch limit throughout the interval. ${n(report.excludedStale)} were excluded.`,
    `Sampling every ${report.stepSeconds} s produced ${n(report.windows.length)} visibility windows with up to ${n(report.maxVisible)} satellites visible at once. Short passes can fall between samples. Window boundaries are accurate to about one sampling interval.`,
    report.usedSatellites === 0
      ? 'No satellites meet the epoch limit. Update the catalog to generate a prediction.'
      : `GDOP was 10 or lower for ${report.geometryCoverage.toFixed(1)}% of the interval under equal pseudorange weights and a common receiver clock. This geometric measure does not estimate Starlink Doppler positioning accuracy.`,
    'Predicted Doppler uses range rate and the configured carrier frequency. Estimating actual positioning accuracy requires measured signals, clock drift, beam scheduling and signal availability.',
  ];
  if (report.propagationFailed)
    lines.push(
      `SGP4 propagation failed at least once for ${n(report.propagationFailed)} satellites. Failed samples are excluded from visibility counts.`,
    );
  return lines;
}

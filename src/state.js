/**
 * 共享状态管理
 *
 * 解决的问题：
 *   用户通过 loadData 加载了某个文件后，
 *   analyze、visualize、recommend 工具也应该操作同一份数据。
 *   但之前每个工具各自调用 loadFinancialData()，互不关联。
 *
 * 解决方案：
 *   用一个全局状态存储"当前正在操作的数据"，
 *   所有工具通过 getCurrentData() 获取，
 *   loadData 工具通过 setCurrentData() 更新。
 *
 * 数据流：
 *   loadData 加载文件 → setCurrentData(data) → 存入 state
 *   analyze/visualize/recommend → getCurrentData() → 从 state 读取
 */

// 当前数据状态
let currentData = null;
// 当前数据来源描述（文件路径或"默认金融数据"）
let currentSource = "";

/**
 * 设置当前操作的数据（loadData 工具调用）
 * @param {Array<Object>} data - 解析后的数据数组
 * @param {string} source - 数据来源描述
 */
export function setCurrentData(data, source) {
  currentData = data;
  currentSource = source;
}

/**
 * 获取当前操作的数据（所有工具共用）
 * 如果还没有加载过数据，返回 null
 * @returns {{ data: Array<Object>|null, source: string }}
 */
export function getCurrentData() {
  return { data: currentData, source: currentSource };
}

/**
 * 清空当前数据（退出时调用）
 */
export function clearCurrentData() {
  currentData = null;
  currentSource = "";
}

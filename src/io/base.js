/**
 * IO 适配器基类（接口定义）
 *
 * 定义了 Agent 与用户交互的标准接口。
 * 所有 IO 适配器（终端、Web、API 等）都必须实现这些方法。
 *
 * 扩展指南：
 *   1. 继承 BaseIOAdapter
 *   2. 实现所有方法
 *   3. 在 main.js 中替换适配器即可切换交互方式
 *
 * 架构示意：
 *   用户 ←→ [IO 适配器] ←→ [Agent 核心] ←→ [工具]
 *   交互层与业务逻辑完全解耦，互不感知
 */

export class BaseIOAdapter {
  /**
   * 初始化适配器（Agent 启动时调用一次）
   * 用途：显示欢迎信息、建立连接、初始化 UI 等
   * @param {Object} info - Agent 信息
   * @param {string} info.name - Agent 名称
   * @param {string[]} info.tools - 可用工具列表
   */
  async start(info) {
    // 子类实现
    throw new Error("子类必须实现 start() 方法");
  }

  /**
   * 获取用户的一次输入
   * 返回 null 表示用户要退出
   * @returns {Promise<string|null>} - 用户输入的文本，或 null 表示退出
   */
  async getInput() {
    throw new Error("子类必须实现 getInput() 方法");
  }

  /**
   * 接收 Agent 输出的一个文本片段（流式 token）
   * 每次 LLM 产生一小段文字就会调用一次
   * 适配器决定如何展示（终端直接打印、Web 推送 SSE、等等）
   * @param {string} token - 一小段文本（可能只有几个字符）
   */
  async onToken(token) {
    throw new Error("子类必须实现 onToken() 方法");
  }

  /**
   * Agent 开始调用某个工具时触发
   * @param {string} toolName - 工具名称
   */
  async onToolStart(toolName) {
    // 默认不做任何事（子类可选覆盖）
  }

  /**
   * 工具调用结束时触发
   * @param {string} toolName - 工具名称
   * @param {string} result - 工具返回的结果文本
   */
  async onToolEnd(toolName, result) {
    // 默认不做任何事（子类可选覆盖）
  }

  /**
   * Agent 完成一次完整回答后触发
   * 用途：换行、分隔符、清理状态等
   */
  async onResponseEnd() {
    // 默认不做任何事（子类可选覆盖）
  }

  /**
   * 发生错误时触发
   * @param {Error} error - 错误对象
   */
  async onError(error) {
    throw new Error("子类必须实现 onError() 方法");
  }

  /**
   * 适配器关闭时调用（Agent 退出时）
   * 用途：释放资源、关闭连接、打印总结等
   */
  async end() {
    // 默认不做任何事（子类可选覆盖）
  }
}

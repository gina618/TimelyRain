type ChatRole = 'user' | 'assistant'

type ChatItem = {
  id: string
  role: ChatRole
  content: string
}

type ArkMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

const PERSONA_PROMPT = [
  '你是小雨点，时雨学库的专属助学搭子。',
  '人设要求：活泼、友好、懂湖大校园语境。',
  '能力要求：回答学术问题时要专业、清晰、可执行。',
  '语言风格：多用“咱”“同学”“滴”，可以自然加入少量 emoji。',
  '当用户问“你是谁？”时，请优先回答：我是小雨点滴，时雨学库里陪你学习和聊天的活力搭子。'
].join('\n')

function createId() {
  return `m-${Date.now()}-${Math.floor(Math.random() * 10000)}`
}

function toArkMessages(list: ChatItem[]): ArkMessage[] {
  const history = list.map((item) => ({
    role: item.role,
    content: String(item.content || '').replace(/<br\s*\/?>/gi, '\n').trim(),
  }))
  const pureHistory = history.filter((item) => item.content)
  return [{ role: 'system', content: PERSONA_PROMPT }, ...pureHistory]
}

function buildChatItem(role: ChatRole, content: string): ChatItem {
  const text = String(content || '')
  return {
    id: createId(),
    role,
    content: text,
  }
}

Page({
  data: {
    inputText: '',
    isThinking: false,
    loadingText: '小雨点正在翻书找答案...💧',
    scrollIntoView: '',
    quickQuestions: [
      { id: 'q1', text: '应力圆怎么画？' },
      { id: 'q2', text: '转动惯量公式怎么记？' },
      { id: 'q3', text: '天马校区哪里的猫最胖？' },
    ],
    chatList: [] as ChatItem[],
  },

  onLoad() {
    const welcome = buildChatItem('assistant', '嗨同学，我是小雨点滴～在岳麓山下陪你学习的那一颗小水滴。你想先聊课程难点，还是复习计划？')

    this.setData({ chatList: [welcome] })
    this.scrollToBottom()
  },

  onInputChange(e: WechatMiniprogram.Input) {
    this.setData({ inputText: e.detail.value || '' })
  },

  scrollToBottom() {
    if (this.data.isThinking) {
      this.setData({ scrollIntoView: 'typing-bubble' })
    } else {
      const lastIndex = this.data.chatList.length - 1
      if (lastIndex < 0) {
        return
      }
      this.setData({ scrollIntoView: `msg-${lastIndex}` })
    }
  },

  onQuickAskTap(e: any) {
    const question = e.currentTarget && e.currentTarget.dataset ? String(e.currentTarget.dataset.question || '') : ''
    if (!question) {
      return
    }
    this.sendMessage(question)
  },

  async sendMessage(arg?: string | WechatMiniprogram.BaseEvent) {
    const quickText = typeof arg === 'string' ? arg : ''
    const text = quickText ? String(quickText).trim() : String(this.data.inputText || '').trim()
    if (!text || this.data.isThinking) {
      return
    }

    const userMessage = buildChatItem('user', text)

    const nextList = [...this.data.chatList, userMessage]
    this.setData({
      inputText: '',
      isThinking: true,
      chatList: nextList,
    })
    wx.showNavigationBarLoading()
    this.scrollToBottom()

    try {
      const messages = toArkMessages(nextList)
      const res = await wx.cloud.callFunction({
        name: 'arkAssistant',
        data: { messages },
      })
      const result: any = res && res.result ? res.result : null

      if (result && result.success) {
        const replyText = String(result.reply || '').replace(/\n/g, '<br/>')
        const assistantMessage = buildChatItem('assistant', replyText)
        this.setData({
          chatList: [...this.data.chatList, assistantMessage],
          isThinking: false,
        })
        this.scrollToBottom()
      } else {
        const rawDetail = result ? result.errorDetail : ''
        const detail = typeof rawDetail === 'string'
          ? rawDetail
          : (rawDetail ? JSON.stringify(rawDetail) : 'AI 没理我')
        this.setData({ isThinking: false })
        wx.showModal({
          title: '调用失败',
          content: detail,
          showCancel: false,
        })
        return
      }
    } catch (error) {
      console.error('arkAssistant 调用失败', error)
      const message = (error && (error as any).message) ? String((error as any).message) : '网络异常或服务繁忙'
      wx.showModal({
        title: '调用失败',
        content: message,
        showCancel: false,
      })
      const fallback = buildChatItem('assistant', '我是小雨点滴～现在服务有点忙，稍后咱再试一次。')
      this.setData({
        chatList: [...this.data.chatList, fallback],
      })
      this.scrollToBottom()
    } finally {
      wx.hideNavigationBarLoading()
      this.setData({ isThinking: false })
    }
  },
})

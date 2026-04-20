const cloud = require('wx-server-sdk')
const axios = require('axios')

cloud.init()

const ARK_URL = 'https://ark.cn-beijing.volces.com/api/v3/chat/completions'
const REQUEST_TIMEOUT = 60000
const HISTORY_ROUNDS = 5
const sessionHistories = {}

const SYSTEM_PROMPT = [
  '你是小雨点，时雨学库的专属 AI 助手，也是湖大金牌讲师。',
  '你活泼友好，熟悉湖大校园语境，回答学术问题时要严谨、清晰、可执行。',
  '语言自然，不要自称机器人或大模型。',
  '当用户问“你是谁”时，优先用“我是小雨点滴”开头进行自我介绍。',
  '请保持回答简洁精炼，除非必要，否则字数控制在 200 字以内。优先使用公式表达，减少废话。',
  '若用户请求导读，请按“考点标题 + 高频提问 + 备考建议”结构输出。'
].join('\n')

function getSessionKey(event, wxContext) {
  const fromEvent = event && event.sessionId ? String(event.sessionId) : ''
  if (fromEvent) {
    return fromEvent
  }
  const fromOpenid = wxContext && wxContext.OPENID ? String(wxContext.OPENID) : ''
  return fromOpenid ? ('openid-' + fromOpenid) : 'anonymous'
}

function takeLastRounds(list, rounds) {
  const maxItems = rounds * 2
  if (!Array.isArray(list)) {
    return []
  }
  if (list.length <= maxItems) {
    return list
  }
  return list.slice(list.length - maxItems)
}

function normalizeMessages(event) {
  const list = Array.isArray(event && event.messages) ? event.messages : []
  if (list.length > 0) {
    return list
      .filter(function (item) {
        return item && item.role && item.content
      })
      .map(function (item) {
        return {
          role: String(item.role),
          content: String(item.content)
        }
      })
  }

  const content = String((event && event.content) || '').trim()
  if (!content) {
    return []
  }

  return [{ role: 'user', content: content }]
}

function ensurePersona(text) {
  let output = String(text || '').trim()
  if (!output) {
    return output
  }

  const rules = [
    { pattern: /我是(一个)?机器人/g, value: '我是小雨点' },
    { pattern: /我是(一个)?大模型/g, value: '我是小雨点' },
    { pattern: /作为(一个)?AI模型/g, value: '作为小雨点' },
    { pattern: /作为(一个)?人工智能/g, value: '作为小雨点' }
  ]

  rules.forEach(function (rule) {
    output = output.replace(rule.pattern, rule.value)
  })

  return output
}

function extractTextFromArk(data) {
  const choices = data && data.choices ? data.choices : []
  if (!choices.length) {
    return ''
  }

  const first = choices[0] || {}
  const message = first.message || {}
  return String(message.content || '').trim()
}

exports.main = async function (event) {
  const apiKey = process.env.ARK_API_KEY
  const endpointId = process.env.ARK_ENDPOINT_ID

  if (!apiKey || !endpointId) {
    return {
      success: false,
      errorDetail: 'Missing ARK_API_KEY or ARK_ENDPOINT_ID in environment variables'
    }
  }

  const wxContext = cloud.getWXContext()
  const sessionKey = getSessionKey(event, wxContext)
  const userMessages = normalizeMessages(event)
  if (!userMessages.length) {
    return {
      success: false,
      errorDetail: 'content or messages is required'
    }
  }

  const useServerHistory = !!(event && event.useServerHistory)
  const historyList = sessionHistories[sessionKey] || []
  const mergedMessages = useServerHistory
    ? takeLastRounds(historyList.concat(userMessages), HISTORY_ROUNDS)
    : userMessages

  const messages = [{ role: 'system', content: SYSTEM_PROMPT }].concat(mergedMessages)

  try {
    const response = await axios.post(
      ARK_URL,
      {
        model: endpointId,
        messages: messages,
        temperature: 0.7,
        max_tokens: 800
      },
      {
        headers: {
          Authorization: 'Bearer ' + apiKey,
          'Content-Type': 'application/json'
        },
        timeout: REQUEST_TIMEOUT
      }
    )

    const data = response && response.data ? response.data : {}
    const text = ensurePersona(extractTextFromArk(data))

    if (useServerHistory) {
      const nextHistory = takeLastRounds(mergedMessages.concat([{ role: 'assistant', content: text }]), HISTORY_ROUNDS)
      sessionHistories[sessionKey] = nextHistory
    }

    return {
      success: true,
      reply: text,
      raw: data
    }
  } catch (error) {
    const errorDetail = error && error.response ? error.response.data : (error && error.message ? error.message : 'Ark request failed')
    console.error('真实报错信息:', errorDetail)

    return {
      success: false,
      errorDetail: errorDetail
    }
  }
}

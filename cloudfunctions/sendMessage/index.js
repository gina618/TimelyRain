const cloud = require('wx-server-sdk')

cloud.init()

exports.main = async (event, context) => {
  const { openid, status, title } = event
  if (!openid) return { success: false, message: 'openid required' }

  try {
    await cloud.openapi.subscribeMessage.send({
      touser: openid,
      templateId: 'your-template-id', // 替换为实际模板ID
      data: {
        thing1: { value: title },
        phrase2: { value: status === 1 ? '已通过' : '已拒绝' },
        time3: { value: new Date().toLocaleString() }
      }
    })
    return { success: true }
  } catch (err) {
    console.error('发送消息失败', err)
    return { success: false, error: err }
  }
}
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

const ADMIN_OPENIDS = ['omH9X12oHtefZD4BMPZfHhN8ORgU']
const DEFAULT_KEYWORDS = ['test', '测试', 'demo', '调试', '123', 'abc']

function escapeRegex(input) {
  return String(input || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildKeywordRegex(keywords) {
  const safeWords = (keywords || [])
    .map((k) => String(k || '').trim())
    .filter(Boolean)
    .map(escapeRegex)

  if (!safeWords.length) {
    return null
  }

  return new RegExp(`(${safeWords.join('|')})`, 'i')
}

exports.main = async (event) => {
  const wxContext = cloud.getWXContext()
  const adminOpenid = wxContext.OPENID || ''

  if (!ADMIN_OPENIDS.includes(adminOpenid)) {
    return {
      success: false,
      message: '权限不足，仅管理员可执行清理',
      cleaned: 0,
      scanned: 0,
      deletedFiles: 0,
      failedFileDeletes: []
    }
  }

  const keywords = Array.isArray(event && event.keywords) && event.keywords.length ? event.keywords : DEFAULT_KEYWORDS
  const matchRegex = buildKeywordRegex(keywords)
  if (!matchRegex) {
    return {
      success: false,
      message: '无有效关键词，已取消清理',
      cleaned: 0,
      scanned: 0,
      deletedFiles: 0,
      failedFileDeletes: []
    }
  }

  const maxScan = Number(event && event.maxScan) > 0 ? Math.min(Number(event.maxScan), 200) : 100

  let allRecords = []
  let skip = 0
  while (skip < maxScan) {
    const pageRes = await db.collection('study_files')
      .where({ isDeleted: _.neq(true) })
      .skip(skip)
      .limit(20)
      .get()

    const pageList = pageRes.data || []
    if (!pageList.length) {
      break
    }

    allRecords = allRecords.concat(pageList)
    skip += pageList.length

    if (pageList.length < 20) {
      break
    }
  }

  const targets = allRecords.filter((item) => {
    const title = String(item && item.title ? item.title : '')
    const nickname = String(item && item.nickname ? item.nickname : '')
    return matchRegex.test(title) || matchRegex.test(nickname)
  })

  if (!targets.length) {
    return {
      success: true,
      message: '未命中测试数据，无需清理',
      cleaned: 0,
      scanned: allRecords.length,
      deletedFiles: 0,
      failedFileDeletes: []
    }
  }

  const fileList = []
  targets.forEach((item) => {
    const fileID = String(item && item.filePath ? item.filePath : '').trim()
    if (fileID && /^cloud:/.test(fileID)) {
      fileList.push(fileID)
    }
  })

  const failedFileDeletes = []
  let deletedFiles = 0

  if (fileList.length) {
    const uniqueFileList = Array.from(new Set(fileList))
    for (let i = 0; i < uniqueFileList.length; i += 50) {
      const chunk = uniqueFileList.slice(i, i + 50)
      const delRes = await cloud.deleteFile({ fileList: chunk })
      const list = (delRes && delRes.fileList) || []
      list.forEach((entry) => {
        if (entry && entry.status === 0) {
          deletedFiles += 1
        } else {
          failedFileDeletes.push({
            fileID: entry && entry.fileID ? entry.fileID : '',
            status: entry && entry.status,
            errMsg: entry && entry.errMsg ? entry.errMsg : ''
          })
        }
      })
    }
  }

  const removeTasks = targets.map((item) => db.collection('study_files').doc(item._id).remove())
  await Promise.all(removeTasks)

  await db.collection('admin_logs').add({
    data: {
      action: 'cleanup_test_data',
      adminOpenid,
      scanned: allRecords.length,
      cleaned: targets.length,
      deletedFiles,
      failedFileDeletesCount: failedFileDeletes.length,
      keywords,
      createTime: db.serverDate()
    }
  })

  return {
    success: true,
    message: `清理完成，共删除 ${targets.length} 条记录`,
    cleaned: targets.length,
    scanned: allRecords.length,
    deletedFiles,
    failedFileDeletes
  }
}

const cloud = require('wx-server-sdk')

cloud.init()

exports.main = async (event, context) => {
  const { fileID } = event
  if (!fileID) {
    return { success: false, message: 'fileID is required' }
  }

  try {
    await cloud.deleteFile({ fileList: [fileID] })
    return { success: true, message: 'File deleted successfully' }
  } catch (err) {
    console.error('Delete file error', err)
    return { success: false, message: 'Delete file failed', error: err }
  }
}
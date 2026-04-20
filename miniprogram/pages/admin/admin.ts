// pages/admin/admin.ts
interface PageData {
  activeTab: number
  pendingList: any[]
  reviewedList: any[]
  isLoading: boolean
  isCleaning: boolean
}

const ADMIN_OPENID = 'omH9X12oHtefZD4BMPZfHhN8ORgU'

function getAuthorDisplayName(item: any, currentUserOpenid: string) {
  const uploaderOpenid = String((item && (item._openid || item.author)) || '')
  if (uploaderOpenid === ADMIN_OPENID) {
    return 'TimelyRain'
  }
  if (uploaderOpenid && uploaderOpenid === currentUserOpenid) {
    return '我分享的'
  }
  return String((item && item.nickname) || '').trim() || '细无声'
}

Page({
  data: {
    activeTab: 0,
    pendingList: [] as any[],
    reviewedList: [] as any[],
    isLoading: true,
    isCleaning: false
  },

  onLoad() {
    const app = getApp()
    const isAdmin = app.globalData && app.globalData.isAdmin

    if (!isAdmin) {
      wx.showModal({
        title: '权限不足',
        content: '您不是管理员，正在返回首页',
        showCancel: false,
        success: () => {
          wx.redirectTo({ url: '/pages/index/index' })
        }
      })
      return
    }

    this.loadStudyFiles()
  },

  onTabChange(e: any) {
    const index = e.currentTarget.dataset.index
    this.setData({ activeTab: index })
  },

  async loadStudyFiles() {
    this.setData({ isLoading: true })
    const db = wx.cloud.database()
    const app = getApp() as any
    const currentUserOpenid = String((app.globalData && app.globalData.openid) ? app.globalData.openid : '')

    try {
      const [pendingRes, reviewedRes] = await Promise.all([
        db.collection('study_files').where({ isApproved: 0, isDeleted: false }).get(),
        db.collection('study_files').where({ isApproved: db.command.in([1, 2]), isDeleted: false }).get(),
      ])

      this.setData({
        pendingList: (pendingRes.data || []).map((item: any) => ({
          ...item,
          authorDisplayName: getAuthorDisplayName(item, currentUserOpenid)
        })),
        reviewedList: (reviewedRes.data || []).map((item: any) => ({
          ...item,
          authorDisplayName: getAuthorDisplayName(item, currentUserOpenid)
        })),
        isLoading: false
      })
    } catch (err) {
      console.error('加载文件失败', err)
      this.setData({ isLoading: false })
      wx.showToast({ title: '加载失败', icon: 'error' })
    }
  },

  async ensureAdminLogsCollection(db: any) {
    // 判断admin_logs集合是否存在，不存在就尝试创建一个试探记录。
    try {
      await db.collection('admin_logs').limit(1).get()
      return
    } catch (err: any) {
      if (err.errCode === -502005 || (err.errMsg && err.errMsg.includes('collection not exists'))) {
        console.warn('admin_logs 不存在，尝试创建...')
        const tempDoc = await db.collection('admin_logs').add({
          data: {
            action: 'init',
            targetId: 'init',
            adminOpenid: 'system',
            createTime: db.serverDate()
          }
        })
        // 删除临时文档
        await db.collection('admin_logs').doc(tempDoc._id).remove()
        return
      }
      throw err
    }
  },

  async updateApproval(itemId: string, status: number) {
    this.setData({ isLoading: true })
    const db = wx.cloud.database()

    try {
      await db.collection('study_files').doc(itemId).update({ data: { isApproved: status } })
      // 记录日志
      const app = getApp() as any
      const adminOpenid = (app.globalData && app.globalData.openid) ? app.globalData.openid : ''
      await this.ensureAdminLogsCollection(db)
      await db.collection('admin_logs').add({
        data: {
          action: status === 1 ? 'approve' : 'reject',
          targetId: itemId,
          adminOpenid,
          createTime: db.serverDate()
        }
      })
      // 发送订阅消息
      const item = this.data.pendingList.find((p: any) => p._id === itemId)
      if (item) {
        wx.cloud.callFunction({
          name: 'sendMessage',
          data: { openid: item.author, status, title: item.title }
        }).catch(err => console.error('发送消息失败', err))
      }
      wx.showToast({ title: status === 1 ? '已通过' : '已拒绝', icon: 'success' })
      this.loadStudyFiles()
    } catch (err) {
      console.error('更新审核状态失败', err)
      this.setData({ isLoading: false })
      wx.showToast({ title: '操作失败', icon: 'error' })
    }
  },

  onApprove(e: any) {
    const itemId = e.currentTarget.dataset.id
    this.updateApproval(itemId, 1)
  },

  onReject(e: any) {
    const itemId = e.currentTarget.dataset.id
    this.updateApproval(itemId, 2)
  },

  onCleanupTestData() {
    if (this.data.isCleaning) {
      return
    }

    wx.showModal({
      title: '清理测试数据',
      content: '将批量删除标题/昵称命中测试关键词的记录，并同步删除对应云存储文件。是否继续？',
      confirmText: '立即清理',
      confirmColor: '#ff4d4f',
      success: async (res) => {
        if (!res.confirm) {
          return
        }

        this.setData({ isCleaning: true })
        wx.showLoading({ title: '清理中...', mask: true })

        try {
          const result: any = await wx.cloud.callFunction({
            name: 'cleanupTestData',
            data: {
              keywords: ['test', '测试', 'demo', '调试', '123', 'abc'],
              maxScan: 100
            }
          })

          const payload = result && result.result ? result.result : {}
          if (!payload.success) {
            throw new Error(payload.message || '云函数返回失败')
          }

          const cleaned = Number(payload.cleaned || 0)
          const deletedFiles = Number(payload.deletedFiles || 0)
          const failedCount = Array.isArray(payload.failedFileDeletes) ? payload.failedFileDeletes.length : 0

          wx.showModal({
            title: '清理完成',
            content: `已删除记录 ${cleaned} 条，删除云文件 ${deletedFiles} 个${failedCount ? `，失败 ${failedCount} 个` : ''}`,
            showCancel: false
          })

          await this.loadStudyFiles()
        } catch (err: any) {
          console.error('清理测试数据失败', err)
          wx.showModal({
            title: '清理失败',
            content: String((err && (err.errMsg || err.message)) || '请检查云函数部署与权限配置'),
            showCancel: false
          })
        } finally {
          wx.hideLoading()
          this.setData({ isCleaning: false })
        }
      }
    })
  },

  async onDelete(e: any) {
    const itemId = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认删除',
      content: '确定要删除该资料吗？此操作可恢复。',
      success: async (res) => {
        if (res.confirm) {
          this.setData({ isLoading: true })
          const db = wx.cloud.database()
          try {
            await db.collection('study_files').doc(itemId).update({ data: { isDeleted: true } })
            // 记录日志
            const app = getApp() as any
            const adminOpenid = (app.globalData && app.globalData.openid) ? app.globalData.openid : ''
            await this.ensureAdminLogsCollection(db)
            await db.collection('admin_logs').add({
              data: {
                action: 'delete',
                targetId: itemId,
                adminOpenid,
                createTime: db.serverDate()
              }
            })
            wx.showToast({ title: '已删除', icon: 'success' })
            this.loadStudyFiles()
          } catch (err) {
            console.error('删除失败', err)
            this.setData({ isLoading: false })
            wx.showToast({ title: '删除失败', icon: 'error' })
          }
        }
      }
    })
  }
})
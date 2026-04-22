// 自定义底部导航栏逻辑 - 时雨学库UI2.0
Component({
  data: {
    selected: 0,
    list: [
      {
        pagePath: "/pages/index/index",
        text: "首页",
        icon: "🏠"
      },
      {
        pagePath: "/pages/detail/detail",
        text: "分类",
        icon: "📂"
      },
      {
        pagePath: "/pages/profile/profile",
        text: "个人中心",
        icon: "🧑"
      }
    ]
  },

  lifetimes: {
    attached() {
      // 页面显示时更新选中状态
      this.updateSelectedTab()
    }
  },

  pageLifetimes: {
    show() {
      // 页面显示时更新选中状态
      this.updateSelectedTab()
    }
  },

  methods: {
    // 更新选中的tab
    updateSelectedTab() {
      const pages = getCurrentPages()
      if (!pages || pages.length === 0) {
        return
      }
      const currentPage = pages[pages.length - 1]
      if (!currentPage || !currentPage.route) {
        return
      }
      const currentPath = `/${currentPage.route}`
      
      const selectedIndex = this.data.list.findIndex(item => item.pagePath === currentPath)
      if (selectedIndex !== -1 && selectedIndex !== this.data.selected) {
        this.setData({
          selected: selectedIndex
        })
      }
    },

    // 切换tab
    switchTab(e: any) {
      const { path, index } = e.currentTarget.dataset
      
      if (index === this.data.selected) return
      
      wx.switchTab({
        url: path,
        success: () => {
          this.setData({
            selected: index
          })
        }
      })
    }
  }
})
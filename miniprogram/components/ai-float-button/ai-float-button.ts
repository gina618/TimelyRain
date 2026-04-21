// AI悬浮按钮组件逻辑 - 时雨学库UI2.0
Component({
  properties: {
    // 是否显示组件
    show: {
      type: Boolean,
      value: true
    },
    // 默认位置 - 右下角
    defaultPosition: {
      type: Object,
      value: {
        x: 600,  // 750rpx屏幕宽度下，600rpx为右下角位置
        y: 1200  // 根据屏幕高度动态调整
      }
    }
  },

  data: {
    // 是否展开（保留兼容）
    isExpanded: false,
    // 当前位置
    position: {
      x: 600,
      y: 1200
    },
    // 拖动状态
    isDragging: false,
    // 屏幕尺寸
    windowWidth: 750,
    windowHeight: 1334,
    // 按钮尺寸
    buttonWidth: 120,
    buttonHeight: 120
  },

  lifetimes: {
    attached() {
      // 获取屏幕尺寸
      const systemInfo = wx.getSystemInfoSync()
      this.setData({
        windowWidth: systemInfo.windowWidth,
        windowHeight: systemInfo.windowHeight,
        position: {
          x: this.properties.defaultPosition.x,
          y: Math.min(
            this.properties.defaultPosition.y,
            systemInfo.windowHeight - 200 // 确保不超出屏幕底部
          )
        }
      })
      
      // 从本地存储读取位置
      this.loadPositionFromStorage()
    }
  },

  methods: {
    // 按钮点击事件
    onButtonTap() {
      if (this.data.isDragging) return
      
      // 直接跳转到AI助手页面
      wx.navigateTo({
        url: '/pages/ai/ai'
      })
    },

    // 触摸结束事件 - 实现吸附边缘
    onTouchEnd() {
      if (this.data.isDragging) {
        const { windowWidth, position, buttonWidth } = this.data
        // 计算吸附位置 - 吸附到左右边缘
        const centerX = position.x + buttonWidth / 2
        let newX = position.x
        
        if (centerX < windowWidth / 2) {
          // 吸附到左边缘
          newX = 20
        } else {
          // 吸附到右边缘
          newX = windowWidth - buttonWidth - 20
        }

        this.setData({
          isDragging: false,
          'position.x': newX
        })
        
        // 保存位置到本地存储
        this.savePositionToStorage()
      }
    },

    // 保存位置到本地存储
    savePositionToStorage() {
      try {
        wx.setStorageSync('aiFloatButtonPosition', this.data.position)
      } catch (error) {
        console.error('保存AI悬浮按钮位置失败:', error)
      }
    },

    // 从本地存储加载位置
    loadPositionFromStorage() {
      try {
        const savedPosition = wx.getStorageSync('aiFloatButtonPosition')
        if (savedPosition) {
          const { windowWidth, windowHeight, buttonWidth, buttonHeight } = this.data
          // 确保位置在屏幕范围内
          const validatedPosition = {
            x: Math.max(20, Math.min(savedPosition.x, windowWidth - buttonWidth - 20)),
            y: Math.max(100, Math.min(savedPosition.y, windowHeight - buttonHeight - 200))
          }
          this.setData({
            position: validatedPosition
          })
        }
      } catch (error) {
        console.error('加载AI悬浮按钮位置失败:', error)
      }
    }
  }
})
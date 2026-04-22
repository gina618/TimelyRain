const cloud = require('wx-server-sdk')
cloud.init({ env: 'cloud1-7gc2j4i437be05d2' })
const db = cloud.database()

exports.main = async (event, context) => {
  try {
    // 优先 categories 集合，兼容 category
    let res = await db.collection('categories').field({ _id: true, name: true, iconClass: true }).get()
    let categories = res.data || []
    if (!categories || categories.length === 0) {
      const res2 = await db.collection('category').field({ _id: true, name: true, iconClass: true }).get()
      categories = res2.data || []
    }
    categories = (categories || []).map((item) => ({
      ...item,
      iconClass: item && item.iconClass ? String(item.iconClass) : ''
    }))
    console.log('getCategoryList result', categories)
    return { success: true, data: categories }
  } catch (err) {
    console.error('getCategoryList error', err)
    return { success: false, errMsg: err.message || err }
  }
}

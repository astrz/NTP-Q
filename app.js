const STORAGE_SEQ_KEY = "iphone_photo_persistent_seq";
const STORAGE_FMT_KEY = "iphone_photo_custom_format";
const STORAGE_SAVE_FMT_KEY = "iphone_photo_save_format";
const DEFAULT_START_SEQ = 1000;
const DEFAULT_FORMAT = "_{seq} {note}";
const DEFAULT_SAVE_FORMAT = "jpg"; // jpg | original
const JPG_QUALITY = 0.92;

const seqBadge = document.getElementById('seqBadge');
const toggleFormatBtn = document.getElementById('toggleFormatBtn');
const formatPanel = document.getElementById('formatPanel');
const formatInput = document.getElementById('formatInput');
const resetFormatBtn = document.getElementById('resetFormatBtn');
const formatPreviewText = document.getElementById('formatPreviewText');
const saveFormatGroup = document.getElementById('saveFormatGroup');
const saveFormatHint = document.getElementById('saveFormatHint');

const cameraInput = document.getElementById('cameraInput');
const takePhotoBtn = document.getElementById('takePhotoBtn');
const shareBtn = document.getElementById('shareBtn');
const clearBtn = document.getElementById('clearBtn');
const saveTip = document.getElementById('saveTip');
const photoList = document.getElementById('photoList');

// 待保存队列：每一项包含 { id, file, seq, note, ext, dataUrl }
let photoQueue = [];

// 读取持久化序号（默认 1000）
function getStoredSeq() {
  const saved = localStorage.getItem(STORAGE_SEQ_KEY);
  const parsed = parseInt(saved, 10);
  return (!isNaN(parsed) && parsed >= 0) ? parsed : DEFAULT_START_SEQ;
}

// 读取持久化命名模板（默认 "_{seq} {note}"）
function getStoredFormat() {
  const saved = localStorage.getItem(STORAGE_FMT_KEY);
  return (saved !== null && saved.trim() !== '') ? saved : DEFAULT_FORMAT;
}

// 读取持久化保存格式（默认统一转 JPG）
function getStoredSaveFormat() {
  const saved = localStorage.getItem(STORAGE_SAVE_FMT_KEY);
  return saved === 'original' ? 'original' : DEFAULT_SAVE_FORMAT;
}

// 获取某张照片保存时使用的扩展名
function getOutputExt(item) {
  return getStoredSaveFormat() === 'jpg' ? '.jpg' : item.ext;
}

// 预览用的示例扩展名
function getPreviewExt() {
  return getStoredSaveFormat() === 'jpg' ? '.jpg' : '.heic';
}

// 刷新保存格式选项的选中态与说明
function updateSaveFormatUI() {
  const current = getStoredSaveFormat();
  saveFormatGroup.querySelectorAll('.seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.format === current);
  });
  saveFormatHint.textContent = current === 'jpg'
    ? '保存时统一转为 JPG（通用性更好；转换失败会自动保留原图）。'
    : '保存时保留拍摄原文件与原始格式（如 HEIC）。';
}

// 获取当前日期 YYYYMMDD
function getTodayStr() {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
}

// 清理非法文件名字符
function cleanText(text) {
  return (text || '').trim().replace(/[\r\n]+/g, ' ').replace(/[\/\\:*?"<>|]/g, '_');
}

// 根据自定义模板生成文件名
function formatFileName(seq, note, ext) {
  const template = getStoredFormat();
  const cleanedNote = cleanText(note);
  const dateStr = getTodayStr();

  let baseName = template
    .replace(/\{seq\}/gi, String(seq))
    .replace(/\{note\}/gi, cleanedNote)
    .replace(/\{date\}/gi, dateStr);

  // 清理因 note 为空产生的多余尾部分隔符（如空格、下划线、横杠）或连续空格
  baseName = baseName.replace(/\s+/g, ' ').replace(/[\s_-]+$/g, '');

  // 兜底防止全空
  if (!baseName) {
    baseName = `_${seq}`;
  }

  return `${baseName}${ext}`;
}

// 刷新顶部状态与预览
function updateUI() {
  const nextSeq = getStoredSeq();
  seqBadge.textContent = `序号: ${nextSeq} ✎`;
  formatPreviewText.textContent = formatFileName(nextSeq, '备注示例', getPreviewExt());

  if (photoQueue.length > 0) {
    shareBtn.style.display = 'block';
    clearBtn.style.display = 'inline-block';
    saveTip.style.display = 'block';

    // JPG 模式且仍有照片在转换时，禁止保存，避免分享时丢失用户手势
    const pending = photoQueue.filter(p => p.jpgState === 'pending').length;
    if (getStoredSaveFormat() === 'jpg' && pending > 0) {
      shareBtn.disabled = true;
      shareBtn.textContent = `⏳ 转换中 (${photoQueue.length - pending}/${photoQueue.length})`;
    } else {
      shareBtn.disabled = false;
      shareBtn.textContent = `💾 保存全部 (${photoQueue.length})`;
    }
  } else {
    shareBtn.style.display = 'none';
    shareBtn.disabled = false;
    clearBtn.style.display = 'none';
    saveTip.style.display = 'none';
  }
}

// 渲染待保存照片列表
function renderPhotoList() {
  photoList.innerHTML = '';
  const reversedQueue = [...photoQueue].reverse();

  reversedQueue.forEach(item => {
    const card = document.createElement('div');
    card.className = 'photo-item';

    const fullName = formatFileName(item.seq, item.note, getOutputExt(item));

    const topBar = document.createElement('div');
    topBar.className = 'photo-item-top';

    const nameDiv = document.createElement('div');
    nameDiv.className = 'photo-item-name';
    nameDiv.textContent = fullName;

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-remove';
    delBtn.textContent = '删除';
    delBtn.onclick = () => {
      photoQueue = photoQueue.filter(p => p.id !== item.id);
      renderPhotoList();
    };

    topBar.appendChild(nameDiv);
    topBar.appendChild(delBtn);

    const itemInput = document.createElement('input');
    itemInput.type = 'text';
    itemInput.className = 'item-note-input';
    itemInput.value = item.note;
    itemInput.placeholder = '输入备注文字（或长按下方照片取字粘贴到这里）...';
    itemInput.oninput = (e) => {
      item.note = e.target.value;
      nameDiv.textContent = formatFileName(item.seq, item.note, getOutputExt(item));
    };

    const imgEl = document.createElement('img');
    imgEl.src = item.dataUrl;
    imgEl.alt = fullName;

    card.appendChild(topBar);
    card.appendChild(itemInput);
    card.appendChild(imgEl);
    photoList.appendChild(card);
  });

  updateUI();
}

// 展开/收起命名格式面板
toggleFormatBtn.addEventListener('click', () => {
  const isVisible = formatPanel.style.display === 'block';
  formatPanel.style.display = isVisible ? 'none' : 'block';
});

// 监听自定义格式输入并实时保存到 localStorage
formatInput.value = getStoredFormat();
formatInput.addEventListener('input', () => {
  const val = formatInput.value;
  if (val.trim() !== '') {
    localStorage.setItem(STORAGE_FMT_KEY, val);
  }
  renderPhotoList(); // 同步更新所有已拍照片的预览文件名
});

// 点击变量标签快速插入模板输入框
document.querySelectorAll('.var-chip').forEach(btn => {
  btn.addEventListener('click', () => {
    const variable = btn.getAttribute('data-var');
    formatInput.value += variable;
    localStorage.setItem(STORAGE_FMT_KEY, formatInput.value);
    formatInput.focus();
    renderPhotoList();
  });
});

// 恢复默认格式
resetFormatBtn.addEventListener('click', () => {
  formatInput.value = DEFAULT_FORMAT;
  localStorage.setItem(STORAGE_FMT_KEY, DEFAULT_FORMAT);
  renderPhotoList();
});

// 切换保存格式并持久化，同步刷新文件名预览
saveFormatGroup.querySelectorAll('.seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    localStorage.setItem(STORAGE_SAVE_FMT_KEY, btn.dataset.format);
    updateSaveFormatUI();
    renderPhotoList();
  });
});

// 手动修改下一张序号
seqBadge.addEventListener('click', () => {
  const currentNext = getStoredSeq();
  const input = prompt("请输入下一张照片的起始序号（如 1000）：", currentNext);
  if (input === null) return;
  const num = parseInt(input.trim(), 10);
  if (!isNaN(num) && num >= 0) {
    localStorage.setItem(STORAGE_SEQ_KEY, String(num));
    updateUI();
  } else {
    alert("请输入有效的非负整数！");
  }
});

// 触发相机拍照
takePhotoBtn.addEventListener('click', () => {
  cameraInput.value = '';
  cameraInput.click();
});

// 监听拍照完成
cameraInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const seq = getStoredSeq();
  localStorage.setItem(STORAGE_SEQ_KEY, String(seq + 1));

  const dotIndex = file.name.lastIndexOf('.');
  const ext = dotIndex !== -1 ? file.name.substring(dotIndex).toLowerCase() : '.jpg';
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const reader = new FileReader();
  reader.onload = (event) => {
    const item = {
      id,
      file,
      seq,
      note: '',
      ext,
      dataUrl: event.target.result,
      jpgBlob: null,
      jpgState: 'pending' // pending | done | failed
    };
    photoQueue.push(item);
    renderPhotoList();

    // 拍照后即在后台预转换，保存时无需异步等待，保留 iOS 分享所需的用户手势
    convertToJpgBlob(file)
      .then(blob => {
        item.jpgBlob = blob;
        item.jpgState = 'done';
      })
      .catch(err => {
        console.warn(`第 ${seq} 张预转换 JPG 失败，将保留原图：`, err);
        item.jpgState = 'failed';
      })
      .then(() => updateUI());
  };
  reader.readAsDataURL(file);
});

// 清空列表
clearBtn.addEventListener('click', () => {
  if (confirm("确定要清空当前已拍的照片列表吗？（序号不会回退）")) {
    photoQueue = [];
    renderPhotoList();
  }
});

// 通过 canvas 将图片转为 JPG Blob
function convertToJpgBlob(file) {
  return new Promise((resolve, reject) => {
    // 本身就是 JPG 时直接用原文件，避免二次编码造成画质损失
    if (file.type === 'image/jpeg') {
      resolve(file);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    const cleanup = () => URL.revokeObjectURL(objectUrl);

    img.onload = () => {
      try {
        let width = img.naturalWidth;
        let height = img.naturalHeight;
        if (!width || !height) {
          cleanup();
          reject(new Error('图片尺寸无效'));
          return;
        }

        // iOS canvas 有面积上限，超高像素照片等比缩到安全范围后再导出
        const MAX_AREA = 16 * 1024 * 1024;
        if (width * height > MAX_AREA) {
          const scale = Math.sqrt(MAX_AREA / (width * height));
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // JPEG 不支持透明通道，先铺白底避免透明区域变黑
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(blob => {
          cleanup();
          if (!blob) {
            reject(new Error('JPG 编码失败'));
            return;
          }
          resolve(blob);
        }, 'image/jpeg', JPG_QUALITY);
      } catch (err) {
        cleanup();
        reject(err);
      }
    };

    img.onerror = () => {
      cleanup();
      reject(new Error('图片解码失败'));
    };

    img.src = objectUrl;
  });
}

// 一键批量保存全部（同步组装文件，确保在用户手势内发起 iOS 分享）
shareBtn.addEventListener('click', () => {
  if (photoQueue.length === 0 || shareBtn.disabled) return;

  const wantJpg = getStoredSaveFormat() === 'jpg';
  const renamedFiles = photoQueue.map(item => {
    // 优先使用拍照后预转换好的 JPG；未就绪或失败则回退原图
    if (wantJpg && item.jpgState === 'done' && item.jpgBlob) {
      return new File(
        [item.jpgBlob],
        formatFileName(item.seq, item.note, '.jpg'),
        { type: 'image/jpeg', lastModified: Date.now() }
      );
    }
    return new File(
      [item.file],
      formatFileName(item.seq, item.note, item.ext),
      { type: item.file.type, lastModified: Date.now() }
    );
  });

  if (navigator.canShare && navigator.canShare({ files: renamedFiles })) {
    navigator.share({
      files: renamedFiles,
      title: `批量保存 ${renamedFiles.length} 张照片`
    }).catch(err => {
      if (err && err.name !== 'AbortError') console.log('分享出错:', err);
    });
  } else {
    alert('当前浏览器不支持一次性批量分享这么多文件，请尝试减少单次数量。');
  }
});

// 初始化
updateSaveFormatUI();
updateUI();

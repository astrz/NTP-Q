const STORAGE_KEY = "iphone_photo_persistent_seq";
const DEFAULT_START_SEQ = 1000;

const noteInput = document.getElementById('noteInput');
const seqBadge = document.getElementById('seqBadge');
const previewNameText = document.getElementById('previewNameText');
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
  const saved = localStorage.getItem(STORAGE_KEY);
  const parsed = parseInt(saved, 10);
  return (!isNaN(parsed) && parsed >= 0) ? parsed : DEFAULT_START_SEQ;
}

// 清理非法文件名字符
function cleanText(text) {
  return (text || '').trim().replace(/[\r\n]+/g, ' ').replace(/[\/\\:*?"<>|]/g, '_');
}

// 生成文件名：_序号 + 空格 + 文字 + 扩展名
function formatFileName(seq, note, ext) {
  const cleaned = cleanText(note);
  return cleaned ? `_${seq} ${cleaned}${ext}` : `_${seq}${ext}`;
}

// 刷新顶部序号与按钮状态
function updateTopUI() {
  const nextSeq = getStoredSeq();
  seqBadge.textContent = `下一张序号: _${nextSeq} ✎`;
  previewNameText.textContent = formatFileName(nextSeq, noteInput.value, '.jpg');

  if (photoQueue.length > 0) {
    shareBtn.style.display = 'block';
    shareBtn.textContent = `💾 一键批量保存全部 (${photoQueue.length} 张)`;
    clearBtn.style.display = 'block';
    saveTip.style.display = 'block';
  } else {
    shareBtn.style.display = 'none';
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

    const fullName = formatFileName(item.seq, item.note, item.ext);

    // 顶部栏（文件名 + 删除按钮）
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

    // 单张备注微调输入框
    const itemInput = document.createElement('input');
    itemInput.type = 'text';
    itemInput.className = 'item-note-input';
    itemInput.value = item.note;
    itemInput.placeholder = '在此修改该照片的备注文字（支持粘贴长按图片提取的文字）...';
    itemInput.oninput = (e) => {
      item.note = e.target.value;
      nameDiv.textContent = formatFileName(item.seq, item.note, item.ext);
    };

    // 照片预览图
    const imgEl = document.createElement('img');
    imgEl.src = item.dataUrl;
    imgEl.alt = fullName;

    card.appendChild(topBar);
    card.appendChild(itemInput);
    card.appendChild(imgEl);
    photoList.appendChild(card);
  });

  updateTopUI();
}

// 手动修改下一张序号
seqBadge.addEventListener('click', () => {
  const currentNext = getStoredSeq();
  const input = prompt("请输入下一张照片的起始序号（如 1000）：", currentNext);
  if (input === null) return;
  const num = parseInt(input.trim(), 10);
  if (!isNaN(num) && num >= 0) {
    localStorage.setItem(STORAGE_KEY, String(num));
    updateTopUI();
  } else {
    alert("请输入有效的非负整数！");
  }
});

// 触发相机拍照
takePhotoBtn.addEventListener('click', () => {
  cameraInput.value = ''; // 在每次重新点击拍照前清空，避免阻塞上一次文件读取
  cameraInput.click();
});

// 监听拍照完成
cameraInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const currentNote = noteInput.value;
  const seq = getStoredSeq();
  localStorage.setItem(STORAGE_KEY, String(seq + 1));

  const dotIndex = file.name.lastIndexOf('.');
  const ext = dotIndex !== -1 ? file.name.substring(dotIndex).toLowerCase() : '.jpg';
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const reader = new FileReader();
  reader.onload = (event) => {
    photoQueue.push({
      id,
      file,
      seq,
      note: currentNote,
      ext,
      dataUrl: event.target.result
    });
    renderPhotoList();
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

// 一键批量保存全部
shareBtn.addEventListener('click', async () => {
  if (photoQueue.length === 0) return;

  const renamedFiles = photoQueue.map(item => {
    const finalName = formatFileName(item.seq, item.note, item.ext);
    return new File([item.file], finalName, {
      type: item.file.type,
      lastModified: Date.now()
    });
  });

  if (navigator.canShare && navigator.canShare({ files: renamedFiles })) {
    try {
      await navigator.share({
        files: renamedFiles,
        title: `批量保存 ${renamedFiles.length} 张照片`
      });
    } catch (err) {
      console.log('取消分享或出错:', err);
    }
  } else {
    alert('当前浏览器不支持一次性批量分享这么多文件，请尝试减少单次数量。');
  }
});

// 初始化
updateTopUI();
noteInput.addEventListener('input', updateTopUI);

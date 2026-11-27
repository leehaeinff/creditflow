const fs = require('fs');
const path = require('path');

let cached;
function loadData() {
  if (!cached) {
    const file = path.join(process.cwd(), 'data', 'qualifications.json');
    cached = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  return cached;
}
function normalize(value) {
  return String(value || '').toLowerCase().replace(/[\s·․・()（）\-_/]/g, '');
}
module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    return res.end(JSON.stringify({ message: 'GET 요청만 지원합니다.' }));
  }
  const query = String(req.query?.q || '').trim();
  if (query.length < 2) {
    res.statusCode = 200;
    return res.end(JSON.stringify({ items: [], configured: true, source: '제28차 자격 학점인정 기준' }));
  }
  try {
    const data = loadData();
    const q = normalize(query);
    const items = data.records
      .map((r) => {
        const name = normalize(r.name);
        let score = 0;
        if (name === q) score = 100;
        else if (name.startsWith(q)) score = 80;
        else if (name.includes(q)) score = 60;
        else if (normalize(r.category).includes(q) || normalize(r.subcategory).includes(q)) score = 15;
        return { r, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.r.name.localeCompare(b.r.name, 'ko'))
      .slice(0, 30)
      .map(({ r }) => ({
        name: r.name,
        credits: r.credits,
        creditText: r.credit_text,
        category: r.category,
        subcategory: r.subcategory,
        jobNumber: r.job_number,
        jobKey: r.job_key,
        associateMajors: r.associate_majors,
        bachelorMajors: r.bachelor_majors,
        isNationallyAccreditedPrivate: r.nationally_accredited_private,
        sourcePage: r.source_printed_page,
        sourceUrl: 'https://www.cb.or.kr/',
        sourceTitle: '국가평생교육진흥원 제28차 자격 학점인정 기준',
        requiresDateCheck: /\*|\(|폐지/.test(`${r.credit_text} ${r.name}`) || r.nationally_accredited_private,
        manuallyVerified: false
      }));
    res.statusCode = 200;
    return res.end(JSON.stringify({
      items,
      configured: true,
      source: data.gazette,
      effectiveDate: data.effective_date,
      datasetStatus: 'extracted_pending_validation',
      note: '공식 고시 PDF에서 추출한 후보 데이터입니다. 취득일·공인 유효기간·폐지 여부를 확인한 뒤 학점을 반영하세요.'
    }));
  } catch (error) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ message: '공식 자격 기준 데이터를 불러오지 못했습니다.' }));
  }
};

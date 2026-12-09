import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import ConfirmModal from '../../components/common/ConfirmModal';
import { formatDate } from '../../utils/formatters';

function formatThu(thu) {
  const num = Number(thu);
  if (num === 8 || num === 1) return 'Chủ nhật';
  return `Thứ ${num}`;
}

function getRoomStatusBadge(tinhTrang) {
  if (tinhTrang === 'SanSang') {
    return {
      label: 'Sẵn sàng',
      classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dot: 'bg-emerald-600',
    };
  }
  return {
    label: 'Đang bảo trì',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-600',
  };
}

export default function AcademicRoomsSchedulesPage() {
  const [rooms, setRooms] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [sections, setSections] = useState([]);
  const [semesters, setSemesters] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Schedule filters
  const [semesterFilter, setSemesterFilter] = useState('');
  const [roomFilter, setRoomFilter] = useState('');

  // Room modal
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [roomModalMode, setRoomModalMode] = useState('create');
  const [roomForm, setRoomForm] = useState({
    maPhongHoc: '',
    tenPhong: '',
    sucChua: '60',
    tinhTrang: 'SanSang',
  });
  const [roomFormErr, setRoomFormErr] = useState('');
  const [savingRoom, setSavingRoom] = useState(false);

  // Schedule modal
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleModalMode, setScheduleModalMode] = useState('create');
  const [scheduleForm, setScheduleForm] = useState({
    maLichHoc: '',
    maLopHocPhan: '',
    maPhongHoc: '',
    thu: '2',
    tietBatDau: '1',
    tietKetThuc: '3',
    ngayBatDau: '',
    ngayKetThuc: '',
  });
  const [scheduleFormErr, setScheduleFormErr] = useState('');
  const [scheduleConflict, setScheduleConflict] = useState(null);
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'room'|'schedule', id, label }
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rRes, schRes, secRes, semRes] = await Promise.all([
        axiosClient.get('/academic/rooms'),
        axiosClient.get('/academic/schedules'),
        axiosClient.get('/academic/sections'),
        axiosClient.get('/academic/semesters'),
      ]);
      setRooms(Array.isArray(rRes.data?.rooms) ? rRes.data.rooms : []);
      setSchedules(Array.isArray(schRes.data?.schedules) ? schRes.data.schedules : []);
      setSections(Array.isArray(secRes.data?.sections) ? secRes.data.sections : []);
      setSemesters(Array.isArray(semRes.data?.semesters) ? semRes.data.semesters : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải dữ liệu phòng học và lịch học.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const roomMap = useMemo(() => {
    const map = new Map();
    for (const r of rooms) map.set(r.maPhongHoc, r);
    return map;
  }, [rooms]);

  const sectionMap = useMemo(() => {
    const map = new Map();
    for (const s of sections) map.set(s.maLopHocPhan, s);
    return map;
  }, [sections]);

  const filteredSchedules = useMemo(() => {
    return schedules.filter((sch) => {
      const matchSem = !semesterFilter || sch.maHocKy === semesterFilter;
      const matchRoom = !roomFilter || sch.maPhongHoc === roomFilter;
      return matchSem && matchRoom;
    });
  }, [schedules, semesterFilter, roomFilter]);

  useEffect(() => {
    if (!roomModalOpen && !scheduleModalOpen) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (roomModalOpen && !savingRoom) setRoomModalOpen(false);
      if (scheduleModalOpen && !savingSchedule) setScheduleModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [roomModalOpen, savingRoom, scheduleModalOpen, savingSchedule]);

  // Room modal handlers
  const openCreateRoom = () => {
    setRoomModalMode('create');
    setRoomForm({
      maPhongHoc: '',
      tenPhong: '',
      sucChua: '60',
      tinhTrang: 'SanSang',
    });
    setRoomFormErr('');
    setRoomModalOpen(true);
  };

  const openEditRoom = (room) => {
    setRoomModalMode('edit');
    setRoomForm({
      maPhongHoc: room.maPhongHoc || '',
      tenPhong: room.tenPhong || '',
      sucChua: String(room.sucChua ?? 60),
      tinhTrang: room.tinhTrang || 'SanSang',
    });
    setRoomFormErr('');
    setRoomModalOpen(true);
  };

  const handleSaveRoom = async (e) => {
    e.preventDefault();
    setRoomFormErr('');
    setSuccessMsg('');
    const maPhongHoc = roomForm.maPhongHoc.trim();
    const tenPhong = roomForm.tenPhong.trim();
    const sucChuaNum = Number(roomForm.sucChua);
    if (roomModalMode === 'create' && !maPhongHoc) {
      setRoomFormErr('Vui lòng nhập Mã phòng học.');
      return;
    }
    if (!tenPhong) {
      setRoomFormErr('Vui lòng nhập Tên phòng học.');
      return;
    }
    if (!Number.isInteger(sucChuaNum) || sucChuaNum <= 0) {
      setRoomFormErr('Sức chứa phải là số nguyên dương.');
      return;
    }
    setSavingRoom(true);
    try {
      const payload = {
        tenPhong,
        sucChua: sucChuaNum,
        tinhTrang: roomForm.tinhTrang,
      };
      if (roomModalMode === 'create') {
        const res = await axiosClient.post('/academic/rooms', {
          maPhongHoc,
          ...payload,
        });
        setSuccessMsg(res.data?.message || `Đã thêm phòng học ${maPhongHoc}.`);
      } else {
        const res = await axiosClient.put(
          `/academic/rooms/${encodeURIComponent(maPhongHoc)}`,
          payload
        );
        setSuccessMsg(res.data?.message || `Đã cập nhật phòng học ${maPhongHoc}.`);
      }
      setRoomModalOpen(false);
      await loadAll();
    } catch (err) {
      setRoomFormErr(err.response?.data?.message || 'Không thể lưu phòng học.');
    } finally {
      setSavingRoom(false);
    }
  };

  // Schedule modal handlers
  const openCreateSchedule = () => {
    const defaultSection = sections[0];
    const defaultSem = semesters.find((s) => s.maHocKy === defaultSection?.maHocKy) || semesters[0];
    setScheduleModalMode('create');
    setScheduleForm({
      maLichHoc: '',
      maLopHocPhan: defaultSection?.maLopHocPhan || '',
      maPhongHoc: rooms[0]?.maPhongHoc || '',
      thu: '2',
      tietBatDau: '1',
      tietKetThuc: '3',
      ngayBatDau: defaultSem?.ngayBatDau || '2026-09-01',
      ngayKetThuc: defaultSem?.ngayKetThuc || '2026-12-20',
    });
    setScheduleFormErr('');
    setScheduleConflict(null);
    setScheduleModalOpen(true);
  };

  const openEditSchedule = (sch) => {
    setScheduleModalMode('edit');
    setScheduleForm({
      maLichHoc: sch.maLichHoc || '',
      maLopHocPhan: sch.maLopHocPhan || '',
      maPhongHoc: sch.maPhongHoc || '',
      thu: String(sch.thu ?? 2),
      tietBatDau: String(sch.tietBatDau ?? 1),
      tietKetThuc: String(sch.tietKetThuc ?? 3),
      ngayBatDau: sch.ngayBatDau || '',
      ngayKetThuc: sch.ngayKetThuc || '',
    });
    setScheduleFormErr('');
    setScheduleConflict(null);
    setScheduleModalOpen(true);
  };

  const selectedModalSection = sectionMap.get(scheduleForm.maLopHocPhan);
  const selectedModalRoom = roomMap.get(scheduleForm.maPhongHoc);

  const modalCapacityWarning = useMemo(() => {
    if (!selectedModalSection || !selectedModalRoom) return '';
    const msgs = [];
    if (Number(selectedModalSection.siSoToiDa) > Number(selectedModalRoom.sucChua)) {
      msgs.push(
        `Sĩ số tối đa của lớp (${selectedModalSection.siSoToiDa}) vượt quá sức chứa phòng ${selectedModalRoom.maPhongHoc} (${selectedModalRoom.sucChua} chỗ).`
      );
    }
    if (selectedModalRoom.tinhTrang !== 'SanSang') {
      msgs.push(`Phòng ${selectedModalRoom.maPhongHoc} hiện đang ở trạng thái bảo trì.`);
    }
    return msgs.join(' ');
  }, [selectedModalSection, selectedModalRoom]);

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    setScheduleFormErr('');
    setScheduleConflict(null);
    setSuccessMsg('');

    const thuNum = Number(scheduleForm.thu);
    const tietStart = Number(scheduleForm.tietBatDau);
    const tietEnd = Number(scheduleForm.tietKetThuc);

    if (!scheduleForm.maLopHocPhan || !scheduleForm.maPhongHoc) {
      setScheduleFormErr('Vui lòng chọn Lớp học phần và Phòng học.');
      return;
    }
    if (!Number.isInteger(thuNum) || thuNum < 2 || thuNum > 8) {
      setScheduleFormErr('Thứ phải từ 2 đến 8 (Chủ nhật).');
      return;
    }
    if (!Number.isInteger(tietStart) || !Number.isInteger(tietEnd) || tietStart <= 0 || tietStart > tietEnd) {
      setScheduleFormErr('Tiết bắt đầu và tiết kết thúc không hợp lệ.');
      return;
    }
    if (!scheduleForm.ngayBatDau || !scheduleForm.ngayKetThuc || scheduleForm.ngayBatDau > scheduleForm.ngayKetThuc) {
      setScheduleFormErr('Khoảng ngày bắt đầu / kết thúc không hợp lệ.');
      return;
    }

    setSavingSchedule(true);
    try {
      const payload = {
        maLopHocPhan: scheduleForm.maLopHocPhan,
        maPhongHoc: scheduleForm.maPhongHoc,
        thu: thuNum,
        tietBatDau: tietStart,
        tietKetThuc: tietEnd,
        ngayBatDau: scheduleForm.ngayBatDau,
        ngayKetThuc: scheduleForm.ngayKetThuc,
      };
      if (scheduleModalMode === 'create') {
        const res = await axiosClient.post('/academic/schedules', payload);
        setSuccessMsg(res.data?.message || 'Xếp lịch học thành công.');
      } else {
        const res = await axiosClient.put(
          `/academic/schedules/${encodeURIComponent(scheduleForm.maLichHoc)}`,
          payload
        );
        setSuccessMsg(res.data?.message || 'Cập nhật lịch học thành công.');
      }
      setScheduleModalOpen(false);
      await loadAll();
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Không thể lưu lịch học.';
      setScheduleFormErr(errMsg);
      if (err.response?.data?.conflict) {
        setScheduleConflict(err.response.data.conflict);
      }
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    setSuccessMsg('');
    try {
      const url =
        deleteTarget.type === 'room'
          ? `/academic/rooms/${encodeURIComponent(deleteTarget.id)}`
          : `/academic/schedules/${encodeURIComponent(deleteTarget.id)}`;
      const res = await axiosClient.delete(url);
      setSuccessMsg(res.data?.message || `Đã xóa ${deleteTarget.label}.`);
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.message || `Không thể xóa ${deleteTarget.label}.`);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold text-[#0F172A] tracking-tight">
          Quản lý Phòng học &amp; Lịch học
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Quản lý danh mục phòng học, sức chứa và bố trí lịch học cho các lớp học phần (tự động kiểm tra trùng phòng &amp; trùng lịch giảng viên).
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-medium"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Đóng"
            className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            aria-label="Đóng"
            className="text-emerald-600 hover:text-emerald-800 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Section 1: PHONGHOC */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                1. Quản lý Phòng học ({rooms.length})
              </h2>
              <p className="text-xs text-[#64748B]">
                Danh mục phòng học, sức chứa tối đa và tình trạng sẵn sàng
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreateRoom}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm phòng học</span>
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex items-center justify-center gap-3 text-[#475569]">
            <div className="w-5 h-5 border-2 border-[#1E3A8A] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Đang tải danh sách phòng học...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Mã phòng
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[200px]">
                    Tên phòng
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Sức chứa
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Tình trạng
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {rooms.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-[#64748B]">
                      Chưa có phòng học nào.
                    </td>
                  </tr>
                ) : (
                  rooms.map((r) => {
                    const badge = getRoomStatusBadge(r.tinhTrang);
                    return (
                      <tr key={r.maPhongHoc} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-1 rounded">
                            {r.maPhongHoc}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-sm font-semibold text-[#0F172A]">
                          {r.tenPhong}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-sm text-[#0F172A] tabular-nums whitespace-nowrap">
                          {r.sucChua} chỗ
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${badge.classes}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditRoom(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  type: 'room',
                                  id: r.maPhongHoc,
                                  label: `phòng học ${r.maPhongHoc}`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Xóa</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 2: LICHHOC */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#1E3A8A] flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                2. Thiết lập Lịch học &amp; Bố trí Phòng ({filteredSchedules.length})
              </h2>
              <p className="text-xs text-[#64748B]">
                Đối chiếu sức chứa phòng học và kiểm tra xung đột lịch phòng / lịch giảng viên
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Lọc lịch học theo học kỳ"
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="bg-white border border-[#E2E8F0] text-[#0F172A] text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
            >
              <option value="">Tất cả học kỳ</option>
              {semesters.map((hk) => (
                <option key={hk.maHocKy} value={hk.maHocKy}>
                  {hk.tenHocKy} ({hk.namHoc})
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc lịch học theo phòng học"
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="bg-white border border-[#E2E8F0] text-[#0F172A] text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-[#1E3A8A] cursor-pointer"
            >
              <option value="">Tất cả phòng học</option>
              {rooms.map((r) => (
                <option key={r.maPhongHoc} value={r.maPhongHoc}>
                  {r.maPhongHoc} — {r.tenPhong}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={openCreateSchedule}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#00236F] text-white text-sm font-medium transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Xếp lịch học mới</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Mã lịch
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Lớp HP
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[180px]">
                  Môn học
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[150px]">
                  Giảng viên
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Thứ &amp; Tiết
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Ngày học
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                  Phòng học
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[160px]">
                  Cảnh báo / Sĩ số
                </th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-right whitespace-nowrap">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] bg-white">
              {filteredSchedules.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-sm text-[#64748B]">
                    Chưa có lịch học nào phù hợp.
                  </td>
                </tr>
              ) : (
                filteredSchedules.map((sch) => {
                  const sec = sectionMap.get(sch.maLopHocPhan);
                  const room = roomMap.get(sch.maPhongHoc);
                  const overCapacity =
                    sec && room && Number(sec.siSoToiDa) > Number(room.sucChua);
                  const roomMaintenance = room && room.tinhTrang !== 'SanSang';

                  return (
                    <tr key={sch.maLichHoc} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-4 py-3.5 font-mono text-xs text-[#475569] whitespace-nowrap">
                        {sch.maLichHoc}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-0.5 rounded">
                          {sch.maLopHocPhan}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-sm font-semibold text-[#0F172A]">
                          {sch.tenMonHoc}
                        </div>
                        <div className="font-mono text-xs text-[#64748B]">
                          {sch.maMonHoc} • {sch.maHocKy}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-[#334155]">
                        {sch.tenGiangVien || (
                          <span className="text-xs text-[#94A3B8]">Chưa phân công</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-sm font-semibold text-[#0F172A]">
                          {formatThu(sch.thu)}
                        </div>
                        <div className="font-mono text-xs text-[#1E3A8A]">
                          Tiết {sch.tietBatDau}–{sch.tietKetThuc}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#475569] whitespace-nowrap tabular-nums">
                        {formatDate(sch.ngayBatDau)} → {formatDate(sch.ngayKetThuc)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-[#0F172A] bg-slate-100 px-2 py-0.5 rounded">
                          {sch.maPhongHoc}
                        </span>
                        <div className="text-xs text-[#64748B] mt-0.5">
                          {sch.tenPhong}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {overCapacity || roomMaintenance ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-medium">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {overCapacity
                                ? `Vượt sức chứa (${sec.siSoToiDa}/${room.sucChua})`
                                : 'Phòng bảo trì'}
                            </span>
                          </span>
                        ) : sec && room ? (
                          <span className="font-mono text-emerald-700 font-medium">
                            {sec.siSoHienTai}/{sec.siSoToiDa} (Phòng {room.sucChua})
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditSchedule(sch)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5F9] text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                type: 'schedule',
                                id: sch.maLichHoc,
                                label: `lịch học ${sch.maLichHoc}`,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Room Modal */}
      {roomModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="room-modal-title"
        >
          <div className="w-full max-w-md bg-white border border-[#E2E8F0] rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <h3 id="room-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                {roomModalMode === 'create'
                  ? 'Thêm phòng học mới'
                  : `Cập nhật phòng học (${roomForm.maPhongHoc})`}
              </h3>
              <button
                type="button"
                onClick={() => !savingRoom && setRoomModalOpen(false)}
                aria-label="Đóng"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRoom} className="p-5 space-y-4">
              {roomFormErr && (
                <div
                  role="alert"
                  className="flex items-center gap-2 px-3 py-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{roomFormErr}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Mã phòng học <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={roomForm.maPhongHoc}
                  onChange={(e) =>
                    setRoomForm((p) => ({ ...p, maPhongHoc: e.target.value }))
                  }
                  disabled={roomModalMode === 'edit'}
                  placeholder="VD: D3-201"
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md disabled:bg-[#F1F5F9]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Tên phòng học <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={roomForm.tenPhong}
                  onChange={(e) =>
                    setRoomForm((p) => ({ ...p, tenPhong: e.target.value }))
                  }
                  placeholder="VD: Phòng D3-201 (Nhà D3)"
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Sức chứa <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={roomForm.sucChua}
                    onChange={(e) =>
                      setRoomForm((p) => ({ ...p, sucChua: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Tình trạng
                  </label>
                  <select
                    value={roomForm.tinhTrang}
                    onChange={(e) =>
                      setRoomForm((p) => ({ ...p, tinhTrang: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                  >
                    <option value="SanSang">Sẵn sàng (SanSang)</option>
                    <option value="BaoTri">Đang bảo trì (BaoTri)</option>
                  </select>
                </div>
              </div>
              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => !savingRoom && setRoomModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingRoom}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-md disabled:opacity-60 cursor-pointer"
                >
                  {savingRoom ? 'Đang lưu...' : 'Lưu phòng học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Schedule Modal */}
      {scheduleModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <h3 id="schedule-modal-title" className="text-[16px] font-semibold text-[#0F172A]">
                {scheduleModalMode === 'create'
                  ? 'Xếp lịch học mới'
                  : `Cập nhật lịch học (${scheduleForm.maLichHoc})`}
              </h3>
              <button
                type="button"
                onClick={() => !savingSchedule && setScheduleModalOpen(false)}
                aria-label="Đóng"
                className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSchedule} className="p-5 space-y-4">
              {scheduleFormErr && (
                <div
                  role="alert"
                  className="p-3.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs space-y-1.5"
                >
                  <div className="flex items-center gap-2 font-semibold text-sm">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>{scheduleFormErr}</span>
                  </div>
                  {scheduleConflict && (
                    <div className="pl-6 font-mono text-[11px] text-red-700 bg-red-100/60 p-2 rounded">
                      Chi tiết xung đột: Lớp <strong>{scheduleConflict.maLopHocPhan}</strong> •{' '}
                      {formatThu(scheduleConflict.thu)} (Tiết {scheduleConflict.tietBatDau}–
                      {scheduleConflict.tietKetThuc}) • Phòng{' '}
                      <strong>{scheduleConflict.maPhongHoc}</strong> • Từ{' '}
                      {scheduleConflict.ngayBatDau} đến {scheduleConflict.ngayKetThuc}
                    </div>
                  )}
                </div>
              )}

              {modalCapacityWarning && (
                <div
                  role="status"
                  className="flex items-start gap-2 px-3 py-2.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{modalCapacityWarning}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Lớp học phần <span className="text-red-600">*</span>
                </label>
                <select
                  value={scheduleForm.maLopHocPhan}
                  onChange={(e) =>
                    setScheduleForm((p) => ({ ...p, maLopHocPhan: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                  required
                >
                  <option value="">-- Chọn lớp học phần --</option>
                  {sections.map((s) => (
                    <option key={s.maLopHocPhan} value={s.maLopHocPhan}>
                      {s.maLopHocPhan} — {s.tenMonHoc} ({s.tenGiangVien || 'Chưa phân công GV'}, tối đa {s.siSoToiDa})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Phòng học <span className="text-red-600">*</span>
                </label>
                <select
                  value={scheduleForm.maPhongHoc}
                  onChange={(e) =>
                    setScheduleForm((p) => ({ ...p, maPhongHoc: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                  required
                >
                  <option value="">-- Chọn phòng học --</option>
                  {rooms.map((r) => (
                    <option key={r.maPhongHoc} value={r.maPhongHoc}>
                      {r.maPhongHoc} — {r.tenPhong} (Sức chứa {r.sucChua} •{' '}
                      {r.tinhTrang === 'SanSang' ? 'Sẵn sàng' : 'Bảo trì'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Thứ <span className="text-red-600">*</span>
                  </label>
                  <select
                    value={scheduleForm.thu}
                    onChange={(e) =>
                      setScheduleForm((p) => ({ ...p, thu: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-md bg-white"
                  >
                    {[2, 3, 4, 5, 6, 7, 8].map((d) => (
                      <option key={d} value={String(d)}>
                        {formatThu(d)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Tiết bắt đầu <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={scheduleForm.tietBatDau}
                    onChange={(e) =>
                      setScheduleForm((p) => ({ ...p, tietBatDau: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Tiết kết thúc <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={scheduleForm.tietKetThuc}
                    onChange={(e) =>
                      setScheduleForm((p) => ({ ...p, tietKetThuc: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Ngày bắt đầu <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="date"
                    value={scheduleForm.ngayBatDau}
                    onChange={(e) =>
                      setScheduleForm((p) => ({ ...p, ngayBatDau: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Ngày kết thúc <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="date"
                    value={scheduleForm.ngayKetThuc}
                    onChange={(e) =>
                      setScheduleForm((p) => ({ ...p, ngayKetThuc: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#E2E8F0] rounded-md"
                    required
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => !savingSchedule && setScheduleModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#E2E8F0] rounded-md hover:bg-[#F1F5F9] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingSchedule}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A8A] hover:bg-[#00236F] rounded-md disabled:opacity-60 cursor-pointer"
                >
                  {savingSchedule ? 'Đang kiểm tra & lưu...' : 'Lưu lịch học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        variant="danger"
        title="Xác nhận xóa"
        message={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa ${deleteTarget.label}? Thao tác sẽ bị từ chối nếu dữ liệu đang được sử dụng.`
            : ''
        }
        confirmText="Xác nhận xóa"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}

# Thử nghiệm học trọng số cho dự đoán 1X2 trước trận

**Mô hình mới chưa đạt 60–70%.** Tỷ lệ đúng tính trên lựa chọn có xác suất cao nhất trong ba kết quả chủ nhà thắng, hòa và khách thắng sau 90 phút. Các trận có xác suất bằng nhau ở vị trí cao nhất chia đều điểm. Mỗi lần so sánh dùng cùng danh sách trận cho cả hai mô hình.

| Mẫu kiểm tra | Số trận | Elo + Poisson | Học thêm trọng số | Chênh lệch số trận đúng |
| --- | ---: | ---: | ---: | ---: |
| Cả mùa 2022/23 | 1.826 | 974 (53,34%) | 964 (52,79%) | −10 |
| Riêng các trận có đủ bảy nhóm trong mùa 2022/23 | 1.580 | 847 (53,61%) | 837 (52,97%) | −10 |
| 20/11–14/12/2026, đủ cả 17 chỉ số | 205 | 98 (47,80%) | 99 (48,29%) | +1 |

Trong 205 trận năm 2026, dự đoán thay đổi ở 7 trận. Mô hình mới sửa đúng 3 trận, đổi sai 2 trận và cả hai cùng sai ở 2 trận còn lại. Cần đúng thêm 24 trận để đạt 60%. Cả 205 trận đều có trong lần so sánh xG trước đây. Chúng được giữ riêng khi học trọng số lần này, nhưng kết quả thực tế đã được dùng để đánh giá phương pháp cũ.

Điểm Brier đo sai số xác suất của cả ba kết quả, càng thấp càng tốt. Điểm này giảm từ 0,591710 xuống 0,591392 trên cả mùa 2022/23 và từ 0,621441 xuống 0,619910 trong mẫu 2026. Thay đổi nhỏ này chưa đủ cơ sở để thay mô hình trên web.

## Cách kiểm tra

- Dữ liệu gồm Premier League, La Liga, Serie A, Bundesliga và Ligue 1. Mỗi trận chỉ dùng lịch sử trước ngày thi đấu. Khi dự đoán trận sau, mô hình có thể đọc dữ liệu của những trận trước đã kết thúc trong cùng giai đoạn kiểm tra. Trọng số được giữ cố định.
- Với [9.029 trận Understat do Arkadiusz Karos tổng hợp](https://www.kaggle.com/datasets/arkadiuszkaros/soccer-data-of-teams-players-and-shots-2018-2023), mùa 2018/19 cung cấp lịch sử ban đầu. Giai đoạn 2019/20–2020/21 có 3.002 trận học trọng số, mùa 2021/22 có 1.578 trận chọn mức phạt. Cả mô hình gốc và phần điều chỉnh đều được huấn luyện lại với dữ liệu đến 22/05/2022 trước khi chấm mùa 2022/23.
- Với 705 trận ESPN mùa 2026/27, dùng phiên bản Elo + Poisson của web. Học trên 6.260 trận đủ điều kiện ở kho cũ và ESPN đến 18/10/2026, chọn mức phạt trên 159 trận kế tiếp, rồi học lại trên 6.419 trận đến 08/11/2026. Trận kiểm tra đầu tiên diễn ra ngày 20/11/2026. Mẫu ESPN lấy thống kê từng đội và 11 người đá chính từ các trận đã kết thúc. Xem [ví dụ thống kê Brentford](https://sports.core.api.espn.com/v2/sports/soccer/leagues/eng.1/events/401879206/competitions/401879206/competitors/337/statistics) và [đội hình](https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event=401879206).
- Hồi quy logistic đa lớp học hệ số riêng cho ba kết quả. Mỗi hệ số điều chỉnh log xác suất gốc theo chênh lệch chỉ số chủ nhà trừ đội khách. Chênh lệch được chuẩn hóa theo tập học và giới hạn trong ±3 độ lệch chuẩn. Chọn mức phạt L2 bằng log loss thấp nhất trên tập chọn tham số. Các hệ số trong [bảng trọng số](seven-weights.csv) không phải tỷ lệ phần trăm hay tác động nhân quả.

## Bảy nhóm chỉ số

| Nhóm | Chỉ số dùng để học |
| --- | --- |
| Tạo cơ hội | xG, npxG và chênh lệch xG 5 trận so với trung bình mùa |
| Phòng ngự | xGA, npxGA và chênh lệch xGA 5 trận so với trung bình mùa |
| Bóng chết | xG tạo ra và phải nhận từ bóng chết |
| Pressing | Trung bình PPDA do nguồn công bố theo trận và số lần đoạt bóng ở ⅓ cuối sân |
| Vòng cấm | Số cú sút thực hiện và phải nhận trong vòng cấm |
| Sân đấu và đối thủ | xG và xGA ở sân tương ứng mùa này, điểm/trận của các đối thủ trong 5–10 trận trước từng lần gặp |
| Nhân sự và lịch thi đấu | Số ngày giữa hai trận tại giải, tối đa 14 ngày, và số vị trí đá chính thay đổi trung bình qua tối đa 5 lần chuyển trận gần nhất |

Mỗi đội cần ít nhất 5 trận tại giải trong mùa hiện tại. Các trung bình gần đây lấy tối đa 10 trận và cần ít nhất 3 quan sát, riêng theo sân cần 2. Khi thiếu chỉ số, phần điều chỉnh của chỉ số đó bằng 0. Khi thiếu toàn bộ một nhóm hoặc chưa đủ lịch sử, giữ dự báo gốc. Có 246 trận như vậy trong mùa 2022/23.

Kho Understat dùng tổng xG từng cú sút, loại phản lưới, đếm bóng chết từ phạt góc, đá phạt trực tiếp và các pha bóng chết khác ngoài penalty. Vùng cấm được ước tính theo tọa độ chuẩn hóa trên sân 105 × 68 m. Khi tổng số cú sút không khớp, bỏ các chỉ số dựa trên cú sút của đội đó trong trận. Hai nguồn có cách đo khác nhau. Chỉ ESPN có số lần đoạt bóng ở ⅓ cuối sân, nên chỉ 259 trận trong tập học cuối có chỉ số này. Lịch sử nhân sự thiếu thời điểm công bố chấn thương. Mô hình không dùng danh sách vắng mặt, đội hình của chính trận dự đoán hay lịch đá cúp.

## Tái lập

Chạy tại thư mục dự án với Python 3 và Node.js. Hai bước thu thập lưu dữ liệu tại `.scratch`. Các tệp nguồn có thể thay đổi khi nhà cung cấp cập nhật.

```powershell
npx tsx scripts/results.ts
python scripts/understat-history.py
npx tsx scripts/seven-data.ts --collect
npx tsx scripts/check-seven.ts
npx tsx --test test/seven.test.ts
```

[Bảng từng trận](seven-predictions.csv) dùng mã 0, 1, 2 tương ứng chủ nhà thắng, hòa, khách thắng. Cột `seven_groups` bằng 1 nếu cả bảy nhóm đều có dữ liệu. [Báo cáo chi tiết](seven-report.json) chứa các hệ số, số trận theo giải và cả kết quả chọn mức phạt.


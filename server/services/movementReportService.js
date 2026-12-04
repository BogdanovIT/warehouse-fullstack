import { Op } from "sequelize";
import Movement from "../models/Movement.js";
import MovementItem from "../models/MovementItem.js";
import { generateMovementExcel } from "./movementExcelGenerator.js";
import emailService from "./emailService.js";
import { MOVEMENT_REPORT_EMAILS, SHERRIZON_SERVICE_EMAILS } from "../config/department.js";
export const generateAndSendMovementReports = async () => {

    const now = new Date()
    const end = new Date(now)
    end.setHours(15, 0, 0, 0)
    const start = new Date(end)
    start.setDate(start.getDate() - 1)

    const prettyDate = `${start.toLocaleDateString('ru-RU')} 15:00 - ${end.toLocaleDateString('ru-RU')} 15:00`
    const safeDate = prettyDate.replace(/:/g, '-')
    console.log(`[Движение] Запуск отчета за ${prettyDate}`)
    const movements = await Movement.findAll({
        where: {
            createdAt: {
                [Op.gte]: start,
                [Op.lt]: end
            },
        },
        include: [
            { model: MovementItem, as: 'items', attributes: ['qrData'] },            
        ],
        order: [['createdAt', 'ASC']],
    })
    const grouped = {}
    for (const m of movements) {
        const dept = m.department || 'Не указано'
        if (!grouped[dept]) grouped[dept] = []
        grouped[dept].push(m)
    }
    const departments = Object.keys(grouped)
    if (departments.length === 0) {
        console.log('[Движение] Движений за день нет')
        return
    }
    for (const dept of departments) {
        const excel = await generateMovementExcel(dept, prettyDate, grouped[dept])
        let allEmails = [...MOVEMENT_REPORT_EMAILS]
        if (dept === "Сервис Шерризон") {
            allEmails = [...allEmails, ...SHERRIZON_SERVICE_EMAILS]
        }
        try {
            await emailService.sendEmail(
                allEmails.join(', '),
                `Движение запчастей по ${dept} за ${prettyDate}`,
                `Отчет по движению запчастей за ${prettyDate}.`,
                [{ filename: `Движение_${dept}_${safeDate}.xlsx`, content: excel}]
            )
            console.log(`[Движение] Отчт отправлен (${dept}): ${allEmails.join(', ')}`)
        } catch (error) {
            console.error(`[Движение] Ошибка отправки (${dept}):`, error.message)
        }
    }
    console.log(`[Движение] Завершено. Подразделений: ${departments.length}`)
}